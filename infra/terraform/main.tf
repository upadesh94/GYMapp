terraform {
  required_version = ">= 1.7.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.60"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

locals {
  name_prefix = "gymapp-${var.environment}"
}

# KMS key for AES-256 encryption at rest (RDS, ElastiCache, field-level PII)
resource "aws_kms_key" "gymapp_data" {
  description             = "KMS key for ${local.name_prefix} data encryption"
  deletion_window_in_days = 30
  enable_key_rotation     = true
}

# VPC for EKS, RDS, and ElastiCache
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.8"

  name = "${local.name_prefix}-vpc"
  cidr = var.vpc_cidr

  azs             = ["${var.aws_region}a", "${var.aws_region}b", "${var.aws_region}c"]
  private_subnets = ["10.0.1.0/24", "10.0.2.0/24", "10.0.3.0/24"]
  public_subnets  = ["10.0.101.0/24", "10.0.102.0/24", "10.0.103.0/24"]

  enable_nat_gateway   = true
  single_nat_gateway   = var.environment != "prod"
  enable_dns_hostnames = true
}

# EKS Cluster
module "eks" {
  source  = "terraform-aws-modules/eks/aws"
  version = "~> 20.20"

  cluster_name    = "${local.name_prefix}-eks"
  cluster_version = "1.30"

  vpc_id                         = module.vpc.vpc_id
  subnet_ids                     = module.vpc.private_subnets
  cluster_endpoint_public_access = true

  eks_managed_node_groups = {
    core = {
      min_size       = var.environment == "prod" ? 3 : 1
      max_size       = var.environment == "prod" ? 10 : 3
      desired_size   = var.environment == "prod" ? 3 : 1
      instance_types = ["t3.medium"]
    }
  }
}

# RDS PostgreSQL 16 (with daily PITR backups & KMS encryption)
resource "aws_db_subnet_group" "postgres" {
  name       = "${local.name_prefix}-pg-subnets"
  subnet_ids = module.vpc.private_subnets
}

resource "aws_db_instance" "postgres" {
  identifier              = "${local.name_prefix}-postgres"
  engine                  = "postgres"
  engine_version          = "16.3"
  instance_class          = var.environment == "prod" ? "db.r6g.large" : "db.t4g.medium"
  allocated_storage       = 50
  max_allocated_storage   = 500
  storage_encrypted       = true
  kms_key_id              = aws_kms_key.gymapp_data.arn
  db_name                 = "gymapp"
  username                = "gymapp_admin"
  manage_master_user_password = true
  db_subnet_group_name    = aws_db_subnet_group.postgres.name
  backup_retention_period = var.environment == "prod" ? 30 : 7
  multi_az                = var.environment == "prod"
  skip_final_snapshot     = var.environment != "prod"
}
