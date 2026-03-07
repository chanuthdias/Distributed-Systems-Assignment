resource "azurerm_resource_group" "rg" {
  name     = var.resource_group_name
  location = var.location1
}

# ----------------------------
# VNET 1 - centralindia
# Kong (public entry) + Joke/DB/ETL
# ----------------------------
resource "azurerm_virtual_network" "vnet1" {
  name                = "vnet1-${local.project}"
  location            = var.location1
  resource_group_name = azurerm_resource_group.rg.name
  address_space       = ["10.10.0.0/16"]
}

resource "azurerm_subnet" "subnet_vnet1" {
  name                 = "subnet1-${local.project}"
  resource_group_name  = azurerm_resource_group.rg.name
  virtual_network_name = azurerm_virtual_network.vnet1.name
  address_prefixes     = ["10.10.1.0/24"]
}


# ----------------------------
# VNET 2 - eastasia
# Moderate + Submit + RabbitMQ
# ----------------------------
resource "azurerm_virtual_network" "vnet2" {
  name                = "vnet2-${local.project}"
  location            = var.location2
  resource_group_name = azurerm_resource_group.rg.name
  address_space       = ["10.20.0.0/16"]
}

resource "azurerm_subnet" "subnet_vnet2" {
  name                 = "subnet2-${local.project}"
  resource_group_name  = azurerm_resource_group.rg.name
  virtual_network_name = azurerm_virtual_network.vnet2.name
  address_prefixes     = ["10.20.1.0/24"]
}

# ----------------------------
# Peering
# ----------------------------
resource "azurerm_virtual_network_peering" "peer_vnet1_to_vnet2" {
  name                      = "peer-vnet1-to-vnet2"
  resource_group_name       = azurerm_resource_group.rg.name
  virtual_network_name      = azurerm_virtual_network.vnet1.name
  remote_virtual_network_id = azurerm_virtual_network.vnet2.id

  allow_virtual_network_access = true
  allow_forwarded_traffic      = true
}

resource "azurerm_virtual_network_peering" "peer_vnet2_to_vnet1" {
  name                      = "peer-vnet2-to-vnet1"
  resource_group_name       = azurerm_resource_group.rg.name
  virtual_network_name      = azurerm_virtual_network.vnet2.name
  remote_virtual_network_id = azurerm_virtual_network.vnet1.id

  allow_virtual_network_access = true
  allow_forwarded_traffic      = true
}