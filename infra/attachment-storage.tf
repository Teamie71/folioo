# 첨부 원본 저장소 (FO-186)
#
# 경험정리 첨부 원본은 프론트가 서버에서 받은 presigned URL로 직접 올린다.
# 서버는 VM 서비스 계정의 ADC로 키 파일 없이 URL을 서명하고, 업로드 확인 때 파일을 읽는다.
#
# 지금은 dev 버킷만 만든다. dev·prod VM은 아직 같은 서비스 계정을 쓰므로
# prod 버킷은 VM 서비스 계정을 분리한 뒤에 추가한다.

resource "google_storage_bucket" "attachment_dev" {
  name     = "folioo-dev-attachments"
  project  = var.project_id
  location = var.region

  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = false
  }

  # 삭제한 원본이 복구용으로 남지 않게 한다. 기본값은 7일 보관이다.
  soft_delete_policy {
    retention_duration_seconds = 0
  }

  # 정리 작업(FO-190) 전까지 dev 테스트 파일이 쌓이지 않게 하는 안전장치. prod에는 두지 않는다.
  lifecycle_rule {
    condition {
      age = 30
    }
    action {
      type = "Delete"
    }
  }

  # 브라우저는 서명된 PUT만 보낸다. 서명에 들어간 헤더를 허용해야 preflight를 통과한다.
  cors {
    origin          = var.attachment_dev_cors_origins
    method          = ["PUT"]
    response_header = ["Content-Type", "x-goog-content-length-range", "x-goog-if-generation-match"]
    max_age_seconds = 3600
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_iam_member.github_actions_storage_admin]
}

# 업로드 확인(complete) 때 메타데이터 조회와 파일 앞부분 읽기
resource "google_storage_bucket_iam_member" "attachment_dev_vm_object_user" {
  bucket = google_storage_bucket.attachment_dev.name
  role   = "roles/storage.objectUser"
  member = "serviceAccount:${module.compute.vm_service_account_email}"
}

# 키 파일 없는 V4 서명. 서버가 IAM signBlob으로 자기 계정의 서명을 요청한다.
resource "google_service_account_iam_member" "vm_runtime_self_token_creator" {
  service_account_id = "projects/${var.project_id}/serviceAccounts/${module.compute.vm_service_account_email}"
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:${module.compute.vm_service_account_email}"
}
