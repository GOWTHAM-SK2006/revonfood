output "alb_dns_name" {
  description = "Application Load Balancer DNS name (point your domain CNAME/ALIAS here)"
  value       = aws_lb.main.dns_name
}

output "ecr_repository_url" {
  description = "Amazon ECR repository URL for GitHub variable ECR_REPOSITORY"
  value       = aws_ecr_repository.app.repository_url
}

output "ecs_cluster_name" {
  description = "ECS cluster name for GitHub variable ECS_CLUSTER"
  value       = aws_ecs_cluster.main.name
}

output "ecs_service_name" {
  description = "ECS service name for GitHub variable ECS_SERVICE"
  value       = aws_ecs_service.app.name
}

output "ecs_task_family" {
  description = "ECS task definition family for GitHub variable ECS_TASK_FAMILY"
  value       = aws_ecs_task_definition.app.family
}

output "github_deploy_role_arn" {
  description = "IAM role ARN for GitHub variable AWS_DEPLOY_ROLE_ARN"
  value       = aws_iam_role.github_actions.arn
}

output "database_secret_arn" {
  description = "AWS Secrets Manager ARN for revon/prod/database"
  value       = aws_secretsmanager_secret.database.arn
}

output "app_secret_arn" {
  description = "AWS Secrets Manager ARN for revon/prod/app"
  value       = aws_secretsmanager_secret.app.arn
}

output "ecs_subnet_ids" {
  description = "Comma-separated subnet IDs for GitHub variable ECS_SUBNET_IDS (one-off migration task)"
  value       = join(",", var.enable_nat_gateway ? aws_subnet.private[*].id : aws_subnet.public[*].id)
}

output "ecs_security_group_id" {
  description = "Security Group ID for GitHub variable ECS_SECURITY_GROUP_ID (one-off migration task)"
  value       = aws_security_group.ecs_tasks.id
}

output "cloudwatch_log_group" {
  description = "CloudWatch Log Group name"
  value       = aws_cloudwatch_log_group.app.name
}

