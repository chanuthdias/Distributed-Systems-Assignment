# outputs.tf
output "kong_public_ip" {
  description = "Public IP address of Kong VM"
  value       = azurerm_public_ip.kong_pip.ip_address
}

output "vm_private_ips" {
  description = "Private IP addresses of all VMs"
  value = {
    vm1 = azurerm_network_interface.vm1_nic.private_ip_address
    vm2 = azurerm_network_interface.vm2_nic.private_ip_address
    vm3 = azurerm_network_interface.vm3_nic.private_ip_address
    vm4 = azurerm_network_interface.vm4_nic.private_ip_address
    vm5 = azurerm_network_interface.vm5_nic.private_ip_address
  }
}