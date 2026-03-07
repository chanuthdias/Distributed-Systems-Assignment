locals {
  project = var.project_name

  ip_vm1_joke_stack = "10.10.1.10"
  ip_vm5_kong       = "10.10.1.11"

  ip_vm2_moderate = "10.20.1.10"
  ip_vm3_submit   = "10.20.1.11"
  ip_vm4_rabbit   = "10.20.1.12"
}