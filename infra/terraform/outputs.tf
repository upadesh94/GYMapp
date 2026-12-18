output "eks_cluster_name" {
  description = "EKS cluster name"
  value       = module.eks.cluster_name
}

output "rds_endpoint" {
  description = "PostgreSQL 16 RDS endpoint"
  value       = aws_db_instance.postgres.endpoint
}

output "kms_key_arn" {
  description = "KMS key ARN for data encryption"
  value       = aws_kms_key.gymapp_data.arn
}
