# Mid-Level DevOps Assessment — GraphQL Serverless Architecture with RDS

A complete, cost-optimized, from-scratch implementation of the assessment brief:
React frontend on S3 + CloudFront, TypeScript Lambda GraphQL handlers behind
API Gateway, a private GraphQL server on ECS Fargate, RDS PostgreSQL in
private subnets, Terraform IaC (SAM alternative for the Lambda tier),
GitHub Actions CI/CD, CloudWatch monitoring/alarms, IAM least-privilege,
Secrets Manager, autoscaling and a documented rollback strategy.

> No real AWS credentials or secrets are committed anywhere in this repo.
> Every secret is a placeholder supplied at deploy time via GitHub Secrets /
> AWS Secrets Manager.

## Architecture

```mermaid
flowchart LR
    U[User Browser] -->|HTTPS| CF[CloudFront CDN<br/>default SSL cert / ACM optional]
    CF -->|OAC, private| S3[(S3 Bucket<br/>React static build)]
    U -->|HTTPS POST /graphql| APIGW[API Gateway HTTP API]
    APIGW --> L[Lambda - TypeScript<br/>GraphQL queries/mutations]
    L -->|private subnets| RDS[(RDS PostgreSQL<br/>private, encrypted)]
    L -->|proxy op, VPC-internal| ALB[Internal ALB]
    ALB --> ECS[ECS Fargate GraphQL Server<br/>private subnets, autoscaling]
    ECS --> RDS
    SM[Secrets Manager<br/>DB credentials] -.-> L
    SM -.-> ECS
    L -.-> CW[CloudWatch Logs/Metrics/Alarms]
    ECS -.-> CW
    RDS -.-> CW
    CW --> SNS[SNS alerts - optional email]
    GH[GitHub Actions CI/CD<br/>OIDC to AWS] -->|build/test/deploy| S3
    GH -->|push image| ECR[ECR]
    ECR --> ECS
    GH -->|terraform apply| L
```

ASCII version: see `docs/architecture.txt`.

### Request flow
1. Browser loads the React app from CloudFront (S3 origin, Origin Access Control, bucket fully private).
2. The app POSTs GraphQL to API Gateway (`VITE_GRAPHQL_URL`).
3. Lambda executes the GraphQL schema against RDS (queries/mutations), or proxies a `serverHealth` / pass-through operation to the private Fargate GraphQL server over the internal ALB — demonstrating Lambda ↔ GraphQL-server ↔ RDS integration.
4. The Fargate server is never internet-facing: private subnets + internal ALB + security groups only.

## Repository layout

```
frontend/          React + Vite + TypeScript SPA
lambda/            TypeScript Lambda GraphQL handler (API Gateway)
graphql-server/    Node/TypeScript GraphQL server + Dockerfile (ECS Fargate)
terraform/         VPC, RDS, ECS Fargate, Lambda+API GW, S3+CloudFront,
                   IAM, Secrets Manager, CloudWatch alarms, autoscaling
sam/               SAM template (alternative way to deploy Lambda + API)
.github/workflows/ ci.yml, deploy-frontend.yml, deploy-backend.yml
docs/              architecture.txt, ASSESSMENT-MAPPING.md
scripts/           smoke-test.sh
```

## Prerequisites
- AWS account + CLI configured (`aws configure` / SSO), permissions to create the resources above
- Terraform >= 1.5, Node.js >= 20, Docker (for the Fargate image), GitHub repo (for CI/CD)
- Optional: SAM CLI (only for the SAM alternative), a domain + ACM cert (only for a custom domain)

## Deploy — step by step

### 1. Infrastructure + backend (Terraform)
```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars   # edit: region, project name, alarm email
# Build the Lambda bundle first (Terraform zips lambda/dist via archive_file):
cd ../lambda && npm ci && npm run build && cd ../terraform
terraform init
terraform plan
terraform apply
```
This creates: VPC (2 AZs, public/private subnets, single NAT — see cost notes),
RDS PostgreSQL (private, encrypted, Secrets-Manager-managed password),
ECS Fargate service + internal ALB + ECR, Lambda + HTTP API,
S3 + CloudFront, IAM roles, CloudWatch alarms, ECS autoscaling.

Note the outputs: `graphql_api_url`, `cloudfront_domain`, `ecr_repository_url`,
`frontend_bucket`, `cloudfront_distribution_id`.

### 2. Push the GraphQL server image, then roll ECS
```bash
aws ecr get-login-password --region <region> | docker login --username AWS --password-stdin <ecr_repository_url>
docker build -t <ecr_repository_url>:latest ./graphql-server
docker push <ecr_repository_url>:latest
aws ecs update-service --cluster <project>-cluster --service <project>-graphql --force-new-deployment
```
(First `terraform apply` creates the service pointing at `:latest`; it becomes
healthy once the first image is pushed. In CI this ordering is automated.)

### 3. Seed the database (optional)
From a bastion / ECS exec / any host inside the VPC:
```bash
psql "$DATABASE_URL" -f docs/seed.sql
```
The app also works without seeding: resolvers fall back to in-memory demo
data when the DB is unreachable, so the demo never hard-fails. (In production
you would remove that fallback — it is flagged in code comments.)

### 4. Frontend
```bash
cd frontend
npm ci
VITE_GRAPHQL_URL=<graphql_api_url> npm run build
aws s3 sync dist/ s3://<frontend_bucket>/ --delete
aws cloudfront create-invalidation --distribution-id <cloudfront_distribution_id> --paths "/*"
```
Open `https://<cloudfront_domain>`.

### 5. CI/CD (GitHub Actions)
Set these in the GitHub repo (Settings → Secrets and variables → Actions):
- Secret `AWS_DEPLOY_ROLE_ARN` — IAM role GitHub OIDC assumes (no static keys)
- Variables: `AWS_REGION`, `FRONTEND_BUCKET`, `CLOUDFRONT_DISTRIBUTION_ID`,
  `ECR_REPOSITORY`, `ECS_CLUSTER`, `ECS_SERVICE`, `VITE_GRAPHQL_URL`

Workflows:
- `ci.yml` — on every PR/push: frontend + lambda + server build/typecheck/test, `terraform fmt -check` + `validate`.
- `deploy-frontend.yml` — on push to `main` touching `frontend/**`: build → S3 sync → CloudFront invalidation.
- `deploy-backend.yml` — on push to `main` touching backend/terraform: build Lambda, build+push Docker image (tagged with git SHA), `terraform apply`, ECS rolling deploy, smoke test, **automatic rollback** to the previous task definition if the smoke test fails.

### SAM alternative (Lambda tier only)
```bash
cd lambda && npm ci && npm run build && cd ../sam
sam build && sam deploy --guided   # needs existing VPC/subnet/SG + secret ARN params
```

## Test / verify
```bash
# GraphQL via API Gateway (Lambda)
curl -s -X POST <graphql_api_url> -H 'content-type: application/json' \
  -d '{"query":"{ health items { id title done } }"}'

# Mutation
curl -s -X POST <graphql_api_url> -H 'content-type: application/json' \
  -d '{"query":"mutation { addItem(title:\"hello\") { id title } }"}'

# Or the bundled smoke test:
GRAPHQL_URL=<graphql_api_url> ./scripts/smoke-test.sh
```
Local dev: `cd graphql-server && npm ci && npm run dev` → http://localhost:4000/graphql
and `cd frontend && npm run dev`.

## Security / IAM
- **Least privilege per service**: Lambda role = CloudWatch Logs + read *only its* DB secret + VPC ENI management; ECS task role = read *only its* DB secret; ECS execution role = pull from *its* ECR repo + logs. No `*` resources on data access.
- **Secrets Manager** holds the RDS master password (Terraform-generated, never in code/tfvars). Apps fetch it at runtime via IAM; GitHub holds only the OIDC role ARN.
- **Network**: RDS + Fargate + Lambda in private subnets; security-group chain ALB→ECS→RDS and Lambda→RDS, no `0.0.0.0/0` ingress except CloudFront/API Gateway (AWS-managed edges). S3 bucket: all public access blocked, CloudFront OAC only.
- **Encryption**: RDS storage encrypted, S3 SSE, TLS everywhere (CloudFront default cert; set `acm_certificate_arn` + `domain_name` variables for a custom domain).
- **CI/CD auth**: GitHub OIDC → short-lived AWS credentials; no long-lived access keys.

## Monitoring & alarms (CloudWatch)
Log groups (14-day retention) for Lambda + ECS. Alarms → SNS (optional email):
Lambda errors > 0, Lambda p95 duration, ECS CPU > 80%, ECS running tasks < desired,
RDS CPU > 80%, RDS free storage low, RDS connections high, ALB 5xx.

## Scaling strategy
- **Lambda**: scales automatically per request; `lambda_reserved_concurrency` variable caps cost/runaway.
- **ECS Fargate**: Application Auto Scaling target-tracking on CPU (70%) and memory, min 1 / max 4 tasks (variables).
- **RDS**: storage autoscaling (20→100 GB); instance class is a variable; optional read replica flag (`enable_read_replica`, default off for cost).
- **CloudFront** caches static assets at the edge; API is uncached.

## Rollback strategy
- **ECS**: images tagged by git SHA; deployment circuit breaker auto-rolls-back failed deployments; CI smoke-test failure re-points the service to the previous task definition revision. Manual: `aws ecs update-service --task-definition <previous-revision>`.
- **Lambda**: publish versions + `live` alias (SAM) / re-apply previous zip via Terraform + git revert; API Gateway stage can be re-pointed.
- **Frontend**: S3 versioning enabled; re-sync previous build artifact + invalidate CloudFront.
- **Infra**: everything in Terraform + git — `git revert` + `terraform apply` restores prior state; RDS automated backups (7 days) + final snapshot on destroy.
- **DB schema**: additive migrations only (expand/contract), so old code keeps working after rollback.

## Cost optimization
Single NAT gateway (not one per AZ), `db.t4g.micro` single-AZ RDS, Fargate
0.25 vCPU/0.5 GB, Lambda arm64 256 MB, CloudFront PriceClass_100, log
retention 14 days, no read replica / no custom domain by default.
Rough idle cost ≈ NAT (~$32/mo) + RDS (~$13) + Fargate (~$9) + ALB (~$16);
Lambda/API GW/S3/CloudFront are pay-per-use ≈ $0 at demo traffic.
`terraform destroy` removes everything (RDS takes a final snapshot first).

## Gaps / what needs your accounts
- Your **AWS account** (deploy target, OIDC role, region choice) and **GitHub repo** (push this code, set the secrets/variables above) — nothing here can be deployed without them.
- Optional: custom domain + ACM certificate; alarm notification email; SAM CLI if you want that path.
- Subscriptions over WebSocket are stubbed in the schema (`itemAdded`) — full AppSync/WebSocket transport is out of scope for this assessment and noted in code.
