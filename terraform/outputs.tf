output "kong_public_ip" {
  value       = azurerm_public_ip.kong_pip.ip_address
  description = "Public IP of Kong VM"
}

output "gateway_url" {
  value       = var.domain_name != "" ? "https://${var.domain_name}" : "https://${azurerm_public_ip.kong_pip.ip_address}"
  description = "Main HTTPS entrypoint for the platform"
}

output "private_ips" {
  value = {
    vm1_joke_stack = local.ip_vm1_joke_stack
    vm2_moderate   = local.ip_vm2_moderate
    vm3_submit     = local.ip_vm3_submit
    vm4_rabbitmq   = local.ip_vm4_rabbit
    vm5_kong       = local.ip_vm5_kong
  }
}

output "kong_fqdn" {
  value       = azurerm_public_ip.kong_pip.fqdn
  description = "Azure DNS name of the Kong VM"
}