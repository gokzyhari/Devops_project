variable "aws_region" {
  type    = string
  default = "ap-south-1"
}

variable "project_name" {
  type    = string
  default = "devops-assessment"
}

variable "alarm_email" {
  description = "Optional email for CloudWatch alarm notifications (SNS). Empty = no subscription."
  type        = string
  default     = ""
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.micro" # cost-optimized; scale up for real load
}

variable "enable_read_replica" {
  type    = bool
  default = false # cost: off by default
}

variable "ecs_cpu" {
  type    = number
  default = 256 # 0.25 vCPU
}

variable "ecs_memory" {
  type    = number
  default = 512 # MB
}

variable "ecs_min_tasks" {
  type    = number
  default = 1
}

variable "ecs_max_tasks" {
  type    = number
  default = 4
}

variable "lambda_reserved_concurrency" {
  description = "Caps Lambda scale/cost. -1 = unreserved."
  type        = number
  default     = 10
}

variable "domain_name" {
  description = "Optional custom domain for CloudFront. Empty = default *.cloudfront.net with default SSL cert."
  type        = string
  default     = ""
}

variable "acm_certificate_arn" {
  description = "ACM cert ARN (must be in us-east-1) when domain_name is set."
  type        = string
  default     = ""
}

variable "image_tag" {
  description = "ECR image tag for the GraphQL server (CI sets this to the git SHA)."
  type        = string
  default     = "latest"
}
