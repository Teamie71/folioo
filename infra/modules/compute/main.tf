locals {
  instances = {
    dev = {
      name        = "${var.name_prefix}-dev-server"
      internal_ip = var.dev_internal_ip
      env         = "dev"
    }
    prod = {
      name        = "${var.name_prefix}-prod-server"
      internal_ip = var.prod_internal_ip
      env         = "prod"
    }
  }
}

# VM마다 전용 서비스 계정을 쓴다. 서버가 이 계정으로 첨부 버킷에 접근하므로 환경끼리 공유하지 않는다.
# test VM은 Terraform 밖에서 만들지만 계정은 여기서 관리한다.
# Secret Manager 권한은 주지 않는다. 설정은 배포 워크플로가 github-actions 계정으로 읽어 VM에 전달한다.
locals {
  runtime_service_accounts = {
    dev  = "${var.name_prefix}-dev-vm-runtime-sa"
    prod = "${var.name_prefix}-prod-vm-runtime-sa"
    test = "${var.name_prefix}-vm-runtime-sa"
  }

  runtime_roles = [
    "roles/logging.logWriter",
    "roles/monitoring.metricWriter",
    "roles/artifactregistry.reader",
  ]

  runtime_role_bindings = {
    for pair in setproduct(keys(local.runtime_service_accounts), local.runtime_roles) :
    "${pair[0]}/${pair[1]}" => { env = pair[0], role = pair[1] }
  }
}

resource "google_service_account" "vm_runtime" {
  for_each = local.runtime_service_accounts

  account_id   = each.value
  project      = var.project_id
  display_name = "${title(var.name_prefix)} ${each.key} VM runtime service account"
}

resource "google_project_iam_member" "vm_runtime" {
  for_each = local.runtime_role_bindings

  project = var.project_id
  role    = each.value.role
  member  = "serviceAccount:${google_service_account.vm_runtime[each.value.env].email}"
}

resource "google_compute_instance" "server" {
  for_each = local.instances

  name                = each.value.name
  project             = var.project_id
  zone                = var.zone
  machine_type        = var.machine_type
  can_ip_forward      = false
  deletion_protection = true
  enable_display      = false
  tags                = concat(var.instance_tags, ["${var.name_prefix}-${each.key}"])

  metadata = {
    enable-oslogin = "TRUE"
  }

  boot_disk {
    auto_delete = true

    initialize_params {
      image = var.boot_image
      size  = var.boot_disk_size_gb
      type  = var.boot_disk_type
    }
  }

  network_interface {
    network    = var.network_id
    subnetwork = var.subnet_id
    network_ip = each.value.internal_ip
    stack_type = "IPV4_ONLY"
  }

  scheduling {
    automatic_restart   = true
    on_host_maintenance = "MIGRATE"
    preemptible         = false
    provisioning_model  = "STANDARD"
  }

  service_account {
    email  = google_service_account.vm_runtime[each.key].email
    scopes = ["https://www.googleapis.com/auth/cloud-platform"]
  }

  metadata_startup_script = <<-EOF
    #!/bin/bash
    set -euxo pipefail

    apt-get update -y
    apt-get install -y ca-certificates curl gnupg lsb-release

    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
    chmod a+r /etc/apt/keyrings/docker.gpg

    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo \"$VERSION_CODENAME\") stable" > /etc/apt/sources.list.d/docker.list
    apt-get update -y
    apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

    systemctl enable docker
    systemctl restart docker

    mkdir -p /opt/folioo
    cat > /opt/folioo/runtime.env <<EOT
    APP_ENV=${each.value.env}
    APP_PORT=${var.app_port}
    APP_HEALTH_PATH=${var.health_check_path}
    EOT

    touch /var/run/folioo-startup-complete
  EOF

  shielded_instance_config {
    enable_integrity_monitoring = true
    enable_secure_boot          = false
    enable_vtpm                 = true
  }

  lifecycle {
    ignore_changes = [metadata_startup_script]
  }

  depends_on = [
    google_project_iam_member.vm_runtime,
  ]
}
