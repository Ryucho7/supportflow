# 추가 AWS 비용을 막기 위해 기본은 비활성이다. 개인 계정에 적용하지 않는 예제다.
terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "5.100.0"
    }
  }
}
provider "aws" {
  region = "ap-southeast-2"
}
variable "enable_storage" {
  type    = bool
  default = false
}
# 실제 환경으로 옮길 때 사용할 비공개 문서 버킷만 예시로 정의한다.
resource "aws_s3_bucket" "manuals" {
  count         = var.enable_storage ? 1 : 0
  bucket_prefix = "supportflow-sandbox-"
  force_destroy = false
  lifecycle { prevent_destroy = true }
}
resource "aws_s3_bucket_public_access_block" "manuals" {
  count                   = var.enable_storage ? 1 : 0
  bucket                  = aws_s3_bucket.manuals[0].id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
