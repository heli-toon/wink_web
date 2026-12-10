export const SUPPORTED_CURRENCIES = ["GHS", "USD"] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const TASK_STATUS_TRANSITIONS: Record<string, readonly string[]> = {
  draft: ["open", "cancelled"],
  open: ["awaiting_payment", "cancelled", "expired"],
  awaiting_payment: ["in_progress", "open", "cancelled"],
  in_progress: ["submitted_for_review", "disputed", "cancelled"],
  submitted_for_review: ["completed", "in_progress", "disputed"],
  disputed: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
  expired: ["open"],
};

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
  "application/zip",
]);

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const ACCOUNT_LOCK_MINUTES = 15;
