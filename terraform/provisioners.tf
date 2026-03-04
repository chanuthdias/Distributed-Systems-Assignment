# provisioners.tf (complete version)
# VM1 Provisioner
resource "null_resource" "provision_vm1" {
  depends_on = [azurerm_linux_virtual_machine.vm1]

  connection {
    type                = "ssh"
    user                = var.admin_username
    private_key         = file(var.ssh_private_key)
    host                = azurerm_network_interface.vm1_nic.private_ip_address
    bastion_host        = azurerm_public_ip.kong_pip.ip_address
    bastion_user        = var.admin_username
    bastion_private_key = file(var.ssh_private_key)
  }

  provisioner "file" {
    content = templatefile("${path.module}/templates/docker-compose-vm1.yml.tpl", {
      rabbitmq_ip = "10.0.2.6"
      db_type     = "mysql" # or "mongo" - can be made variable
    })
    destination = "/home/azureuser/docker-compose.yml"
  }

  provisioner "file" {
    source      = "${path.module}/templates/setup-docker.sh"
    destination = "/home/azureuser/setup-docker.sh"
  }

  provisioner "remote-exec" {
    inline = [
      "chmod +x /home/azureuser/setup-docker.sh",
      "/home/azureuser/setup-docker.sh",
    ]
  }
}

# VM2 Provisioner (Moderate)
resource "null_resource" "provision_vm2" {
  depends_on = [azurerm_linux_virtual_machine.vm2]

  connection {
    type                = "ssh"
    user                = var.admin_username
    private_key         = file(var.ssh_private_key)
    host                = azurerm_network_interface.vm1_nic.private_ip_address
    bastion_host        = azurerm_public_ip.kong_pip.ip_address
    bastion_user        = var.admin_username
    bastion_private_key = file(var.ssh_private_key)
  }

  provisioner "file" {
    content = templatefile("${path.module}/templates/docker-compose-vm2.yml.tpl", {
      rabbitmq_ip = "10.0.2.6"
    })
    destination = "/home/azureuser/docker-compose.yml"
  }

  provisioner "file" {
    source      = "${path.module}/templates/moderate-service/"
    destination = "/home/azureuser/moderate-service"
  }

  provisioner "file" {
    source      = "${path.module}/templates/setup-docker.sh"
    destination = "/home/azureuser/setup-docker.sh"
  }

  provisioner "remote-exec" {
    inline = [
      "chmod +x /home/azureuser/setup-docker.sh",
      "cd /home/azureuser/moderate-service && docker build -t moderate-service:latest .",
      "/home/azureuser/setup-docker.sh",
    ]
  }
}

# VM3 Provisioner (Submit)
resource "null_resource" "provision_vm3" {
  depends_on = [azurerm_linux_virtual_machine.vm3]

  connection {
    type                = "ssh"
    user                = var.admin_username
    private_key         = file(var.ssh_private_key)
    host                = azurerm_network_interface.vm1_nic.private_ip_address
    bastion_host        = azurerm_public_ip.kong_pip.ip_address
    bastion_user        = var.admin_username
    bastion_private_key = file(var.ssh_private_key)
  }

  provisioner "file" {
    content = templatefile("${path.module}/templates/docker-compose-vm3.yml.tpl", {
      rabbitmq_ip = "10.0.2.6"
      db_ip       = "10.0.1.4"
    })
    destination = "/home/azureuser/docker-compose.yml"
  }

  provisioner "file" {
    source      = "${path.module}/templates/setup-docker.sh"
    destination = "/home/azureuser/setup-docker.sh"
  }

  provisioner "remote-exec" {
    inline = [
      "chmod +x /home/azureuser/setup-docker.sh",
      "/home/azureuser/setup-docker.sh",
    ]
  }
}

# VM4 Provisioner (RabbitMQ)
resource "null_resource" "provision_vm4" {
  depends_on = [azurerm_linux_virtual_machine.vm4]

  connection {
    type                = "ssh"
    user                = var.admin_username
    private_key         = file(var.ssh_private_key)
    host                = azurerm_network_interface.vm1_nic.private_ip_address
    bastion_host        = azurerm_public_ip.kong_pip.ip_address
    bastion_user        = var.admin_username
    bastion_private_key = file(var.ssh_private_key)
  }

  provisioner "file" {
    content     = templatefile("${path.module}/templates/docker-compose-vm4.yml.tpl", {})
    destination = "/home/azureuser/docker-compose.yml"
  }

  provisioner "file" {
    source      = "${path.module}/templates/setup-docker.sh"
    destination = "/home/azureuser/setup-docker.sh"
  }

  provisioner "remote-exec" {
    inline = [
      "chmod +x /home/azureuser/setup-docker.sh",
      "/home/azureuser/setup-docker.sh",
    ]
  }
}

# VM5 Provisioner (Kong)
resource "null_resource" "provision_vm5" {
  depends_on = [azurerm_linux_virtual_machine.vm5]

  connection {
    type        = "ssh"
    user        = var.admin_username
    private_key = file("C:/Users/DELL/.ssh/id_rsa")
    host        = azurerm_public_ip.kong_pip.ip_address # Use public IP for Kong
  }

  provisioner "file" {
    content = templatefile("${path.module}/templates/docker-compose-vm5.yml.tpl", {
      joke_ip     = "10.0.1.4"
      submit_ip   = "10.0.2.5"
      moderate_ip = "10.0.2.4"
      rabbitmq_ip = "10.0.2.6"
    })
    destination = "/home/azureuser/docker-compose.yml"
  }

  provisioner "file" {
    source      = "${path.module}/kong/kong.yaml"
    destination = "/home/azureuser/kong.yaml"
  }

  provisioner "file" {
    source      = "${path.module}/templates/certs/"
    destination = "/home/azureuser/certs"
  }

  provisioner "file" {
    source      = "${path.module}/templates/setup-docker.sh"
    destination = "/home/azureuser/setup-docker.sh"
  }

  provisioner "remote-exec" {
    inline = [
      "chmod +x /home/azureuser/setup-docker.sh",
      "mkdir -p /home/azureuser/certs",
      "/home/azureuser/setup-docker.sh",
    ]
  }
}