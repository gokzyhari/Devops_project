output "graphql_api_url" {
  description = "Public GraphQL endpoint (API Gateway -> Lambda). Use as VITE_GRAPHQL_URL."
  value       = "${aws_apigatewayv2_api.graphql.api_endpoint}/graphql"
}

output "cloudfront_domain" {
  value = aws_cloudfront_distribution.frontend.domain_name
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.frontend.id
}

output "frontend_bucket" {
  value = aws_s3_bucket.frontend.id
}

output "ecr_repository_url" {
  value = aws_ecr_repository.graphql.repository_url
}

output "ecs_cluster" {
  value = aws_ecs_cluster.main.name
}

output "ecs_service" {
  value = aws_ecs_service.graphql.name
}

output "rds_endpoint" {
  value = aws_db_instance.main.endpoint
}

output "db_secret_arn" {
  value = aws_secretsmanager_secret.db.arn
}
