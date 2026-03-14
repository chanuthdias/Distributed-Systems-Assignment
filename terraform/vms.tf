# ----------------------------
# Public IPs
# ----------------------------
resource "azurerm_public_ip" "kong_pip" {
  name                = "pip-kong-${local.project}"
  location            = var.location1
  resource_group_name = azurerm_resource_group.rg.name
  allocation_method   = "Static"
  sku                 = "Standard"
  domain_name_label   = "jokeapp"
}

# ----------------------------
# NICs
# ----------------------------
resource "azurerm_network_interface" "nic_vm1" {
  name                = "nic-vm1-${local.project}"
  location            = var.location1
  resource_group_name = azurerm_resource_group.rg.name

  ip_configuration {
    name                          = "ipcfg"
    subnet_id                     = azurerm_subnet.subnet_vnet1.id
    private_ip_address_allocation = "Static"
    private_ip_address            = local.ip_vm1_joke_stack
  }
}

resource "azurerm_network_interface" "nic_vm5" {
  name                = "nic-vm5-${local.project}"
  location            = var.location1
  resource_group_name = azurerm_resource_group.rg.name

  ip_configuration {
    name                          = "ipcfg"
    subnet_id                     = azurerm_subnet.subnet_vnet1.id
    private_ip_address_allocation = "Static"
    private_ip_address            = local.ip_vm5_kong
    public_ip_address_id          = azurerm_public_ip.kong_pip.id
  }
}

resource "azurerm_network_interface" "nic_vm2" {
  name                = "nic-vm2-${local.project}"
  location            = var.location2
  resource_group_name = azurerm_resource_group.rg.name

  ip_configuration {
    name                          = "ipcfg"
    subnet_id                     = azurerm_subnet.subnet_vnet2.id
    private_ip_address_allocation = "Static"
    private_ip_address            = local.ip_vm2_moderate
  }
}

resource "azurerm_network_interface" "nic_vm3" {
  name                = "nic-vm3-${local.project}"
  location            = var.location2
  resource_group_name = azurerm_resource_group.rg.name

  ip_configuration {
    name                          = "ipcfg"
    subnet_id                     = azurerm_subnet.subnet_vnet2.id
    private_ip_address_allocation = "Static"
    private_ip_address            = local.ip_vm3_submit
  }
}

resource "azurerm_network_interface" "nic_vm4" {
  name                = "nic-vm4-${local.project}"
  location            = var.location2
  resource_group_name = azurerm_resource_group.rg.name

  ip_configuration {
    name                          = "ipcfg"
    subnet_id                     = azurerm_subnet.subnet_vnet2.id
    private_ip_address_allocation = "Static"
    private_ip_address            = local.ip_vm4_rabbit
  }
}

# ----------------------------
# VM1 - Joke + DB + ETL
# ----------------------------
resource "azurerm_linux_virtual_machine" "vm1" {
  name                = "vm1-joke-${local.project}"
  location            = var.location1
  resource_group_name = azurerm_resource_group.rg.name
  size                = var.vm_size
  admin_username      = var.admin_username

  network_interface_ids = [azurerm_network_interface.nic_vm1.id]

  admin_ssh_key {
    username   = var.admin_username
    public_key = file(var.ssh_public_key_path)
  }

  os_disk {
    caching              = "ReadWrite"
    storage_account_type = "Standard_LRS"
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "0001-com-ubuntu-server-focal"
    sku       = "20_04-lts-gen2"
    version   = "latest"
  }

  custom_data = base64encode(templatefile("${path.module}/templates/cloudinit-vm1.yaml.tpl", {
    app_dir          = var.app_dir
    acr_login_server = var.acr_login_server
    acr_username     = var.acr_username
    acr_password     = var.acr_password

    env_file_b64 = base64encode(<<-EOT
      DB_TYPE=${lower(var.db_type)}
      JOKE_PORT=3000
      ETL_PORT=3001
      DB_HOST=db
      DB_PORT=3306
      DB_USER=root
      DB_PASSWORD=${var.db_password}
      DB_NAME=jokedb
      MYSQL_HOST=db
      MYSQL_PORT=3306
      MYSQL_USER=root
      MYSQL_PASSWORD=${var.db_password}
      MYSQL_DATABASE=jokedb
      MONGO_HOST=mongo
      MONGO_PORT=27017
      MONGO_DATABASE=jokedb
      RABBITMQ_HOST=${local.ip_vm4_rabbit}
      RABBITMQ_PORT=5672
      RABBITMQ_USER=guest
      RABBITMQ_PASSWORD=guest
      SUBMIT_QUEUE=submit_queue
      MODERATED_QUEUE=moderated_queue
      TYPE_UPDATE_EXCHANGE=type_update_exchange
      EOT
    )

    init_sql_b64 = base64encode(file("${path.root}/../database/init.sql"))

    docker_compose_yaml_b64 = base64encode(templatefile("${path.module}/templates/docker-compose-vm1.yml.tpl", {
      app_dir     = var.app_dir
      db_password = var.db_password
      image_joke  = "${var.acr_login_server}/${var.image_joke}"
      image_etl   = "${var.acr_login_server}/${var.image_etl}"
    }))
  }))
}

# ----------------------------
# VM2 - Moderate
# ----------------------------
resource "azurerm_linux_virtual_machine" "vm2" {
  name                = "vm2-moderate-${local.project}"
  location            = var.location2
  resource_group_name = azurerm_resource_group.rg.name
  size                = var.vm_size
  admin_username      = var.admin_username

  network_interface_ids = [azurerm_network_interface.nic_vm2.id]

  admin_ssh_key {
    username   = var.admin_username
    public_key = file(var.ssh_public_key_path)
  }

  os_disk {
    caching              = "ReadWrite"
    storage_account_type = "Standard_LRS"
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "0001-com-ubuntu-server-focal"
    sku       = "20_04-lts-gen2"
    version   = "latest"
  }

  custom_data = base64encode(templatefile("${path.module}/templates/cloudinit-vm2.yaml.tpl", {
    app_dir          = var.app_dir
    acr_login_server = var.acr_login_server
    acr_username     = var.acr_username
    acr_password     = var.acr_password

    env_file_b64 = base64encode(<<-EOT
      MODERATE_PORT=3100
      RABBITMQ_HOST=${local.ip_vm4_rabbit}
      RABBITMQ_PORT=5672
      RABBITMQ_USER=guest
      RABBITMQ_PASSWORD=guest
      SUBMIT_QUEUE=submit_queue
      MODERATED_QUEUE=moderated_queue
      TYPE_UPDATE_EXCHANGE=type_update_exchange
      MOD_TYPE_UPDATE_QUEUE=mod_type_update
      PUBLIC_BASE_URL=https://${var.domain_name != "" ? var.domain_name : azurerm_public_ip.kong_pip.ip_address}
      OIDC_ENABLED=${var.oidc_enabled}
      OIDC_SECRET=${var.oidc_secret}
      OIDC_ISSUER_BASE_URL=${var.oidc_issuer_base_url}
      OIDC_CLIENT_ID=${var.oidc_client_id}
      OIDC_CLIENT_SECRET=${var.oidc_client_secret}
      OIDC_COOKIE_SECURE=true
      EOT
    )

    docker_compose_yaml_b64 = base64encode(templatefile("${path.module}/templates/docker-compose-vm2.yml.tpl", {
      image_moderate = "${var.acr_login_server}/${var.image_moderate}"
    }))
  }))
}

# ----------------------------
# VM3 - Submit
# ----------------------------
resource "azurerm_linux_virtual_machine" "vm3" {
  name                = "vm3-submit-${local.project}"
  location            = var.location2
  resource_group_name = azurerm_resource_group.rg.name
  size                = var.vm_size
  admin_username      = var.admin_username

  network_interface_ids = [azurerm_network_interface.nic_vm3.id]

  admin_ssh_key {
    username   = var.admin_username
    public_key = file(var.ssh_public_key_path)
  }

  os_disk {
    caching              = "ReadWrite"
    storage_account_type = "Standard_LRS"
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "0001-com-ubuntu-server-focal"
    sku       = "20_04-lts-gen2"
    version   = "latest"
  }

  custom_data = base64encode(templatefile("${path.module}/templates/cloudinit-vm3.yaml.tpl", {
    app_dir          = var.app_dir
    acr_login_server = var.acr_login_server
    acr_username     = var.acr_username
    acr_password     = var.acr_password

    env_file_b64 = base64encode(<<-EOT
      SUBMIT_PORT=3200
      RABBITMQ_HOST=${local.ip_vm4_rabbit}
      RABBITMQ_PORT=5672
      RABBITMQ_USER=guest
      RABBITMQ_PASSWORD=guest
      SUBMIT_QUEUE=submit_queue
      TYPE_UPDATE_EXCHANGE=type_update_exchange
      SUB_TYPE_UPDATE_QUEUE=sub_type_update
      JOKE_SERVICE_URL=http://${local.ip_vm1_joke_stack}:3000
      EOT
    )

    docker_compose_yaml_b64 = base64encode(templatefile("${path.module}/templates/docker-compose-vm3.yml.tpl", {
      image_submit = "${var.acr_login_server}/${var.image_submit}"
    }))
  }))
}

# ----------------------------
# VM4 - RabbitMQ
# ----------------------------
resource "azurerm_linux_virtual_machine" "vm4" {
  name                = "vm4-rabbit-${local.project}"
  location            = var.location2
  resource_group_name = azurerm_resource_group.rg.name
  size                = var.vm_size
  admin_username      = var.admin_username

  network_interface_ids = [azurerm_network_interface.nic_vm4.id]

  admin_ssh_key {
    username   = var.admin_username
    public_key = file(var.ssh_public_key_path)
  }

  os_disk {
    caching              = "ReadWrite"
    storage_account_type = "Standard_LRS"
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "0001-com-ubuntu-server-focal"
    sku       = "20_04-lts-gen2"
    version   = "latest"
  }

  custom_data = base64encode(templatefile("${path.module}/templates/cloudinit-vm4.yaml.tpl", {
    app_dir                 = var.app_dir
    docker_compose_yaml_b64 = base64encode(templatefile("${path.module}/templates/docker-compose-vm4.yml.tpl", {}))
  }))
}

# ----------------------------
# VM5 - Kong API Gateway / Jump Host
# ----------------------------
resource "azurerm_linux_virtual_machine" "vm5" {
  name                = "vm5-kong-${local.project}"
  location            = var.location1
  resource_group_name = azurerm_resource_group.rg.name
  size                = var.vm_size
  admin_username      = var.admin_username

  network_interface_ids = [azurerm_network_interface.nic_vm5.id]

  admin_ssh_key {
    username   = var.admin_username
    public_key = file(var.ssh_public_key_path)
  }

  os_disk {
    caching              = "ReadWrite"
    storage_account_type = "Standard_LRS"
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "0001-com-ubuntu-server-focal"
    sku       = "20_04-lts-gen2"
    version   = "latest"
  }

  custom_data = base64encode(templatefile("${path.module}/templates/cloudinit-kong.yaml.tpl", {
    kong_dir             = var.kong_dir
    kong_public_hostname = var.domain_name != "" ? var.domain_name : azurerm_public_ip.kong_pip.ip_address
    letsencrypt_email    = var.letsencrypt_email

    kong_crt_b64 = base64encode(file(var.kong_cert_path))
    kong_key_b64 = base64encode(file(var.kong_key_path))

    kong_declarative_yaml_b64 = base64encode(templatefile("${path.module}/templates/kong.yaml.tpl", {
      joke_upstream     = "http://${local.ip_vm1_joke_stack}:3000"
      submit_upstream   = "http://${local.ip_vm3_submit}:3200"
      moderate_upstream = "http://${local.ip_vm2_moderate}:3100"
    }))

    docker_compose_yaml_b64 = base64encode(templatefile("${path.module}/templates/docker-compose-kong.yml.tpl", {
      kong_dir = var.kong_dir
    }))
  }))
}
