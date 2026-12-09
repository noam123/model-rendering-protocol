export type AppManagerErrorCode =
  | "app_exists"
  | "app_not_found"
  | "invalid_app_id"
  | "invalid_manifest"
  | "invalid_profile"
  | "lock_timeout"
  | "storage_error";
