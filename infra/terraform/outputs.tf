output "resource_group_name" {
  value = azurerm_resource_group.main.name
}

output "gateway_hostname" {
  value = azurerm_container_app.gateway.latest_revision_fqdn
}

output "redis_host" {
  value = azurerm_redis_cache.main.hostname
}

output "postgresql_fqdn" {
  value = azurerm_postgresql_flexible_server.main.fqdn
}
