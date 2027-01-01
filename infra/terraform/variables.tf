variable "aws_region" {
  description = "AWS region (ap-south-1 Mumbai recommended for India users; eu-west-1 matches Supabase project region)"
  type        = string
  default     = "ap-south-1"
}

variable "environment" {
  description = "Deployment environment name"
  type        = string
  default     = "prod"
}

variable "app_name" {
  description = "Application name prefix"
  type        = string
  default     = "revon"
}

variable "github_repository" {
  description = "GitHub repository in owner/repo format for OIDC trust"
  type        = string
  default     = "GOWTHAM-SK2006/revonfood"
}

variable "github_branch" {
  description = "Branch allowed to assume the GitHub Actions deployment role"
  type        = string
  default     = "main"
}

variable "create_github_oidc_provider" {
  description = "Set false if your AWS account already has the token.actions.githubusercontent.com OIDC provider"
  type        = bool
  default     = true
}

variable "vpc_cidr" {
  description = "CIDR block for the REVON VPC"
  type        = string
  default     = "10.20.0.0/16"
}

variable "container_port" {
  description = "Container port exposed by FastAPI/uvicorn"
  type        = number
  default     = 8000
}

variable "task_cpu" {
  description = "Fargate CPU units (256, 512, 1024, 2048)"
  type        = string
  default     = "512"
}

variable "task_memory" {
  description = "Fargate memory in MiB"
  type        = string
  default     = "1024"
}

variable "desired_count" {
  description = "Desired number of running ECS Fargate tasks"
  type        = number
  default     = 2
}

variable "enable_nat_gateway" {
  description = "Provision a NAT Gateway so Fargate tasks run in private subnets with outbound access to Supabase, ECR, and Secrets Manager"
  type        = bool
  default     = true
}

variable "acm_certificate_arn" {
  description = "ACM certificate ARN for HTTPS on ALB (leave empty only during initial HTTP smoke testing before DNS/ACM setup)"
  type        = string
  default     = ""
}

variable "public_app_url" {
  description = "Public HTTPS origin URL for the application (e.g., https://app.revon.in)"
  type        = string
  default     = ""
}

variable "initial_image_tag" {
  description = "Initial ECR image tag pushed before first service start (immutable Git SHA recommended)"
  type        = string
  default     = "bootstrap"
}

