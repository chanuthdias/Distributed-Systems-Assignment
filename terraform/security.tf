# ----------------------------
# NSG for VM1 - Joke + DB + ETL
# ----------------------------
resource "azurerm_network_security_group" "nsg_vm1" {
  name                = "nsg-vm1-${local.project}"
  location            = var.location1
  resource_group_name = azurerm_resource_group.rg.name

  security_rule {
    name                       = "Allow-App-From-VNet"
    priority                   = 100
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_address_prefix      = "VirtualNetwork"
    destination_address_prefix = "*"
    source_port_range          = "*"
    destination_port_ranges    = ["22", "3000", "3001", "3306", "27017"]
  }
}

# ----------------------------
# NSG for VM5 - Kong
# ----------------------------
resource "azurerm_network_security_group" "nsg_vm5" {
  name                = "nsg-vm5-${local.project}"
  location            = var.location1
  resource_group_name = azurerm_resource_group.rg.name

  security_rule {
    name                       = "Allow-HTTP"
    priority                   = 100
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_address_prefix      = "*"
    destination_address_prefix = "*"
    source_port_range          = "*"
    destination_port_range     = "80"
  }

  security_rule {
    name                       = "Allow-HTTPS"
    priority                   = 110
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_address_prefix      = "*"
    destination_address_prefix = "*"
    source_port_range          = "*"
    destination_port_range     = "443"
  }

  security_rule {
    name                       = "Allow-SSH-From-VNet"
    priority                   = 120
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_address_prefix      = "*"
    destination_address_prefix = "*"
    source_port_range          = "*"
    destination_port_range     = "22"
  }
}

# ----------------------------
# NSG for VM2 - Moderate
# ----------------------------
resource "azurerm_network_security_group" "nsg_vm2" {
  name                = "nsg-vm2-${local.project}"
  location            = var.location2
  resource_group_name = azurerm_resource_group.rg.name

  security_rule {
    name                       = "Allow-Moderate-From-VNet"
    priority                   = 100
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_address_prefix      = "VirtualNetwork"
    destination_address_prefix = "*"
    source_port_range          = "*"
    destination_port_ranges    = ["22", "3100"]
  }
}

# ----------------------------
# NSG for VM3 - Submit
# ----------------------------
resource "azurerm_network_security_group" "nsg_vm3" {
  name                = "nsg-vm3-${local.project}"
  location            = var.location2
  resource_group_name = azurerm_resource_group.rg.name

  security_rule {
    name                       = "Allow-Submit-From-VNet"
    priority                   = 100
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_address_prefix      = "VirtualNetwork"
    destination_address_prefix = "*"
    source_port_range          = "*"
    destination_port_ranges    = ["22", "3200"]
  }
}

# ----------------------------
# NSG for VM4 - RabbitMQ
# ----------------------------
resource "azurerm_network_security_group" "nsg_vm4" {
  name                = "nsg-vm4-${local.project}"
  location            = var.location2
  resource_group_name = azurerm_resource_group.rg.name

  security_rule {
    name                       = "Allow-RabbitMQ-From-VNet"
    priority                   = 100
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_address_prefix      = "VirtualNetwork"
    destination_address_prefix = "*"
    source_port_range          = "*"
    destination_port_ranges    = ["22", "5672", "15672"]
  }
}

# ----------------------------
# NIC to NSG Associations
# ----------------------------
resource "azurerm_network_interface_security_group_association" "assoc_vm1" {
  network_interface_id      = azurerm_network_interface.nic_vm1.id
  network_security_group_id = azurerm_network_security_group.nsg_vm1.id
}

resource "azurerm_network_interface_security_group_association" "assoc_vm5" {
  network_interface_id      = azurerm_network_interface.nic_vm5.id
  network_security_group_id = azurerm_network_security_group.nsg_vm5.id
}

resource "azurerm_network_interface_security_group_association" "assoc_vm2" {
  network_interface_id      = azurerm_network_interface.nic_vm2.id
  network_security_group_id = azurerm_network_security_group.nsg_vm2.id
}

resource "azurerm_network_interface_security_group_association" "assoc_vm3" {
  network_interface_id      = azurerm_network_interface.nic_vm3.id
  network_security_group_id = azurerm_network_security_group.nsg_vm3.id
}

resource "azurerm_network_interface_security_group_association" "assoc_vm4" {
  network_interface_id      = azurerm_network_interface.nic_vm4.id
  network_security_group_id = azurerm_network_security_group.nsg_vm4.id
}
