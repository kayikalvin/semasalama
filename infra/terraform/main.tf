# Sema-Salama — Azure Infrastructure (Terraform scaffold)
# This is a starting point. Customize for your deployment.

terraform {
  required_version = ">= 1.5"
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.0"
    }
  }
}

provider "azurerm" {
  features {
    resource_group {
      prevent_deletion_if_contains_resources = false
    }
  }
}

# ─── Variables ──────────────────────────────────────────────
variable "location" {
  description = "Azure region"
  type        = string
  default     = "East Africa"
}

variable "environment" {
  description = "Deployment environment (dev/staging/prod)"
  type        = string
  default     = "dev"
}

variable "admin_token" {
  description = "Admin API token"
  type        = string
  sensitive   = true
}

# ─── Resource Group ─────────────────────────────────────────
resource "azurerm_resource_group" "main" {
  name     = "rg-semasalama-${var.environment}"
  location = var.location
  tags = {
    Name        = "Sema-Salama"
    Environment = var.environment
  }
}

# ─── Container Apps Environment ─────────────────────────────
resource "azurerm_container_app_environment" "main" {
  name                = "cae-semasalama-${var.environment}"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
}

# ─── PostgreSQL Flexible Server ─────────────────────────────
resource "azurerm_postgresql_flexible_server" "main" {
  name                   = "psql-semasalama-${var.environment}"
  resource_group_name    = azurerm_resource_group.main.name
  location               = azurerm_resource_group.main.location
  version                = "16"
  administrator_login    = "semasalama"
  administrator_password = random_password.db_admin.result
  sku_name               = "B_Standard_B1ms"
  storage_mb             = 32768
  zone                   = null
}

resource "random_password" "db_admin" {
  length  = 24
  special = false
}

# ─── Redis Cache ────────────────────────────────────────────
resource "azurerm_redis_cache" "main" {
  name                = "redis-semasalama-${var.environment}"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  capacity            = 1
  family              = "C"
  sku_name            = "Basic"
  enable_non_ssl_port = false
}

# ─── Container Apps ─────────────────────────────────────────
resource "azurerm_container_app" "gateway" {
  name                         = "ca-gateway-${var.environment}"
  container_app_environment_id = azurerm_container_app_environment.main.id
  resource_group_name          = azurerm_resource_group.main.name
  revision_mode                = "Single"

  template {
    container {
      name   = "gateway"
      image  = "ghcr.io/kayikalvin/semasalama-gateway:${var.environment}"
      cpu    = 0.5
      memory = "1Gi"

      env {
        name        = "DATABASE_URL"
        secret_name = "database-url"
      }
      env {
        name        = "REDIS_HOST"
        secret_name = "redis-host"
      }
      env {
        name        = "REDIS_PASSWORD"
        secret_name = "redis-password"
      }
      env {
        name  = "ADMIN_TOKEN"
        value = var.admin_token
      }
      env {
        name  = "NODE_ENV"
        value = var.environment
      }
    }
  }

  secret {
    name  = "database-url"
    value = "postgresql://${azurerm_postgresql_flexible_server.main.administrator_login}:${random_password.db_admin.result}@${azurerm_postgresql_flexible_server.main.fqdn}:5432/semasalama_db"
  }
  secret {
    name  = "redis-host"
    value = azurerm_redis_cache.main.hostname
  }
  secret {
    name  = "redis-password"
    value = azurerm_redis_cache.main.primary_access_key
  }

  ingress {
    target_port = 5000
    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }
}

# ─── Outputs ────────────────────────────────────────────────
output "gateway_url" {
  value = "https://${azurerm_container_app.gateway.latest_revision_fqdn}"
}

output "database_server" {
  value = azurerm_postgresql_flexible_server.main.fqdn
}
