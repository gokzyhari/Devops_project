# Lambda GraphQL tier + API Gateway HTTP API.
# Build first:  cd ../lambda && npm ci && npm run build
# Terraform zips lambda/dist (+ node_modules must be present: npm ci there).

data "archive_file" "lambda" {
  type        = "zip"
  output_path = "${path.module}/lambda.zip"
  source_dir  = "${path.module}/../lambda"
  excludes    = ["src", "test", "tsconfig.json"]
}

resource "aws_cloudwatch_log_group" "lambda" {
  name              = "/aws/lambda/${var.project_name}-graphql"
  retention_in_days = 14
}

resource "aws_lambda_function" "graphql" {
  function_name = "${var.project_name}-graphql"
  role          = aws_iam_role.lambda.arn
  handler       = "dist/handler.handler"
  runtime       = "nodejs20.x"
  architectures = ["arm64"] # cheaper than x86
  memory_size   = 256
  timeout       = 15

  filename         = data.archive_file.lambda.output_path
  source_code_hash = data.archive_file.lambda.output_base64sha256

  reserved_concurrent_executions = var.lambda_reserved_concurrency

  vpc_config {
    subnet_ids         = aws_subnet.private[*].id
    security_group_ids = [aws_security_group.lambda.id]
  }

  environment {
    variables = {
      DB_SECRET_ARN      = aws_secretsmanager_secret.db.arn
      GRAPHQL_SERVER_URL = "http://${aws_lb.internal.dns_name}/graphql"
      CORS_ORIGIN        = "*"
    }
  }

  depends_on = [aws_cloudwatch_log_group.lambda]
}

resource "aws_apigatewayv2_api" "graphql" {
  name          = "${var.project_name}-graphql-api"
  protocol_type = "HTTP"
  cors_configuration {
    allow_origins = ["*"] # tighten to the CloudFront domain in production
    allow_methods = ["POST", "OPTIONS"]
    allow_headers = ["content-type"]
  }
}

resource "aws_apigatewayv2_integration" "lambda" {
  api_id                 = aws_apigatewayv2_api.graphql.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.graphql.invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "graphql" {
  api_id    = aws_apigatewayv2_api.graphql.id
  route_key = "POST /graphql"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.graphql.id
  name        = "$default"
  auto_deploy = true
  access_log_settings {
    destination_arn = aws_cloudwatch_log_group.apigw.arn
    format          = "$context.requestId $context.status $context.responseLatency"
  }
}

resource "aws_cloudwatch_log_group" "apigw" {
  name              = "/aws/apigateway/${var.project_name}-graphql"
  retention_in_days = 14
}

resource "aws_lambda_permission" "apigw" {
  statement_id  = "AllowApiGatewayInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.graphql.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.graphql.execution_arn}/*/*"
}
