resource "azurerm_container_registry" "acr" {
  name                = var.acr_name
  resource_group_name = azurerm_resource_group.rg.name
  location            = var.location1
  sku                 = "Basic"
  admin_enabled       = var.acr_admin_enabled
}