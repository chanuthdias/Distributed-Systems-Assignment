variable "location1" {
  description = "Region for VNet1 (VM1 and VM5)"
  default     = "centralindia"
}

variable "location2" {
  description = "Region for VNet2 (VM2, VM3, VM4)"
  default     = "eastasia"
}

variable "resource_group_name" {
  default = "joke-rg"
}

variable "admin_username" {
  default = "azureuser"
}

variable "ssh_public_key" {
  # Provide your SSH public key path
  default = "C:/Users/DELL/.ssh/id_rsa.pub"
}

variable "ssh_private_key" {
  description = "Path to the SSH private key file"
  default     = "C:/Users/DELL/.ssh/id_rsa"
}