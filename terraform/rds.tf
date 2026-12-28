resource "aws_db_subnet_group" "main" {
  name       = "${var.project_name}-db-subnets"
  subnet_ids = aws_subnet.private[*].id # private subnets only
}

resource "aws_db_instance" "main" {
  identifier     = "${var.project_name}-postgres"
  engine         = "postgres"
  engine_version = "16"
  instance_class = var.db_instance_class

  allocated_storage     = 20
  max_allocated_storage = 100 # storage autoscaling
  storage_encrypted     = true
  storage_type          = "gp3"

  db_name  = "appdb"
  username = "appuser"
  password = random_password.db.result

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.rds.id]
  publicly_accessible    = false
  multi_az               = false # cost: single AZ; enable for production HA

  backup_retention_period   = 7
  skip_final_snapshot       = false
  final_snapshot_identifier = "${var.project_name}-final"
  deletion_protection       = false # assessment: allow terraform destroy
  apply_immediately         = true

  enabled_cloudwatch_logs_exports = ["postgresql", "upgrade"]
}

# Optional read replica (scaling strategy; off by default for cost).
resource "aws_db_instance" "replica" {
  count               = var.enable_read_replica ? 1 : 0
  identifier          = "${var.project_name}-postgres-replica"
  replicate_source_db = aws_db_instance.main.identifier
  instance_class      = var.db_instance_class
  publicly_accessible = false
  skip_final_snapshot = true
  apply_immediately   = true
}
