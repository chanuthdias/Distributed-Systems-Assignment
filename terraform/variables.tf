variable "project_name" {
  type        = string
  description = "Short project prefix used in naming"
  default     = "jokeopt4"
}

variable "resource_group_name" {
  type    = string
  default = "rg-jokeopt4"
}

variable "location1" {
  type    = string
  default = "centralindia"
}

variable "location2" {
  type    = string
  default = "eastasia"
}

variable "admin_username" {
  type    = string
  default = "azureuser"
}

variable "ssh_public_key_path" {
  type        = string
  description = "Path to your SSH public key"
  default     = "C:/Users/DELL/.ssh/azure_tf_ssh_key.pub"
}

variable "vm_size" {
  type    = string
  default = "Standard_B2ats_v2"
}

variable "db_type" {
  type        = string
  description = "mysql or mongo"
  default     = "mysql"

  validation {
    condition     = contains(["mysql", "mongo"], lower(var.db_type))
    error_message = "db_type must be 'mysql' or 'mongo'."
  }
}

variable "db_password" {
  type      = string
  sensitive = true
  default   = "Chanuth_MySql"
}

variable "acr_name" {
  type        = string
  description = "External ACR name"
  default     = "jokeopt4acr12345"
}

variable "acr_resource_group_name" {
  type        = string
  description = "Resource group that contains the external ACR"
  default     = "joke-acr-rg"
}

variable "acr_login_server" {
  type        = string
  description = "External ACR login server"
  default     = "jokeopt4acr12345.azurecr.io"
}

variable "acr_username" {
  type        = string
  description = "ACR admin username"
  default     = "jokeopt4acr12345"
}

variable "acr_password" {
  type        = string
  description = "ACR admin password"
  sensitive   = true
}

variable "image_joke" {
  type    = string
  default = "joke-service:latest"
}

variable "image_submit" {
  type    = string
  default = "submit-service:latest"
}

variable "image_moderate" {
  type    = string
  default = "moderate-service:latest"
}

variable "image_etl" {
  type    = string
  default = "etl-service:latest"
}

variable "app_dir" {
  type        = string
  description = "Base directory for workload compose files on app VMs"
  default     = "/home/azureuser/app"
}

variable "kong_dir" {
  type        = string
  description = "Base directory for Kong files on the gateway VM"
  default     = "/home/azureuser/kong"
}

variable "domain_name" {
  type        = string
  description = "Public DNS name pointing to the Kong public IP"
  default     = ""
}

variable "letsencrypt_email" {
  type        = string
  description = "Email address for Let's Encrypt when domain_name is set"
  default     = ""
}