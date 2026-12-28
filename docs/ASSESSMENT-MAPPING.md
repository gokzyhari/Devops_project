# Assessment brief → where it is implemented

| Brief item | Implementation |
|---|---|
| React frontend, cost-optimized AWS, caching, access control, SSL | `frontend/` (Vite+React+TS); S3 private bucket + CloudFront OAC + default SSL cert (ACM vars for custom domain) in `terraform/frontend.tf` |
| Lambda functions, TypeScript/Node, GraphQL queries/mutations/subscriptions | `lambda/src/handler.ts` (queries, mutations; subscription field stubbed — see README gaps); SAM in `sam/template.yaml`, Terraform in `terraform/lambda.tf` |
| Private GraphQL server on ECS Fargate, IAM + security best practices | `graphql-server/` + Dockerfile; private subnets, internal ALB, SG chain in `terraform/ecs.tf` |
| RDS PostgreSQL/MySQL, private subnet, SG/VPC | `terraform/rds.tf` + `terraform/vpc.tf` (PostgreSQL, encrypted, Secrets-Manager password) |
| Lambda ↔ GraphQL server ↔ RDS integration | Lambda resolvers query RDS and proxy `serverHealth` to Fargate via internal ALB (`GRAPHQL_SERVER_URL`) |
| CI/CD GitHub Actions, frontend + backend, test before deploy | `.github/workflows/ci.yml`, `deploy-frontend.yml`, `deploy-backend.yml` (OIDC auth) |
| CloudWatch Logs/Metrics/Alarms (errors, latency, invocations, DB connections) | `terraform/monitoring.tf` |
| IAM roles/policies for Lambda, ECS, RDS, CI/CD; secrets handling | `terraform/iam.tf`, OIDC role documented in README |
| Env vars via Secrets Manager + GitHub Actions | `terraform/secrets.tf`; workflows use GitHub secrets/vars, no committed secrets |
| Scaling: ECS Auto Scaling, Lambda, RDS | `terraform/ecs.tf` (target tracking), reserved concurrency var, RDS storage autoscaling + optional replica |
| Rollback via Serverless/GitHub Actions | ECS circuit breaker + CI smoke-test rollback step; README rollback section |
| Architecture diagram | Mermaid in README + `docs/architecture.txt` |
| Documentation: deploy/test, IAM, CI/CD, DB security, monitoring, rollback | README.md |
