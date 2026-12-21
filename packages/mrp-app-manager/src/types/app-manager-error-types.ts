export type AppManagerErrorCode =
  | "app_exists"
  | "app_not_found"
  | "automation_host_not_configured"
  | "automation_host_type_mismatch"
  | "invalid_app_id"
  | "invalid_manifest"
  | "invalid_profile"
  | "lock_timeout"
  | "storage_error";
