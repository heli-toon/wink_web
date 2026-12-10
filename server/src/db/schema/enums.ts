import { customType, pgEnum } from "drizzle-orm/pg-core";

export const citext = customType<{ data: string }>({
  dataType() {
    return "citext";
  },
});

export const appRoleEnum = pgEnum("app_role", ["admin", "moderator", "support", "user"]);
export const userStatusEnum = pgEnum("user_status", ["active", "suspended", "banned", "deleted"]);
export const authTokenTypeEnum = pgEnum("auth_token_type", ["email_verify", "password_reset", "phone_otp"]);
export const clientPlatformEnum = pgEnum("client_platform", ["web", "ios", "android", "unknown"]);

export const currencyEnum = pgEnum("currency_code", ["GHS", "USD"]);
export const accountModeEnum = pgEnum("account_mode", ["client", "worker", "both"]);
export const verificationTierEnum = pgEnum("verification_tier", ["none", "basic", "id_verified", "pro_vetted"]);
export const kycDocTypeEnum = pgEnum("kyc_doc_type", ["ghana_card", "passport", "drivers_license", "trade_cert"]);
export const kycStatusEnum = pgEnum("kyc_status", ["pending", "approved", "rejected", "expired"]);

export const categoryDefaultTypeEnum = pgEnum("category_default_type", ["physical", "digital", "both"]);
export const taskTypeEnum = pgEnum("task_type", ["physical", "digital"]);
export const budgetTypeEnum = pgEnum("budget_type", ["fixed", "hourly", "negotiable"]);
export const taskPriorityEnum = pgEnum("task_priority", ["low", "normal", "urgent", "emergency"]);
export const taskStatusEnum = pgEnum("task_status", [
  "draft",
  "open",
  "awaiting_payment",
  "in_progress",
  "submitted_for_review",
  "completed",
  "disputed",
  "cancelled",
  "expired",
]);
export const attachmentKindEnum = pgEnum("attachment_kind", ["brief", "site_photo", "progress_photo", "deliverable"]);
export const milestoneStatusEnum = pgEnum("milestone_status", [
  "pending",
  "awaiting_payment",
  "funded",
  "in_progress",
  "submitted",
  "approved",
  "disputed",
]);
export const requestStatusEnum = pgEnum("request_status", [
  "pending",
  "shortlisted",
  "accepted",
  "rejected",
  "withdrawn",
]);

export const payoutAccountTypeEnum = pgEnum("payout_account_type", ["bank", "mobile_money"]);
export const escrowStatusEnum = pgEnum("escrow_status", [
  "awaiting_payment",
  "funded",
  "release_requested",
  "released",
  "refunded",
  "partially_refunded",
  "frozen_dispute",
]);
export const txnKindEnum = pgEnum("txn_kind", [
  "escrow_fund",
  "escrow_release",
  "escrow_refund",
  "platform_fee",
  "payout",
  "adjustment",
]);
export const txnDirectionEnum = pgEnum("txn_direction", ["credit", "debit"]);
export const txnStatusEnum = pgEnum("txn_status", [
  "pending",
  "processing",
  "success",
  "failed",
  "reversed",
  "refunded",
]);
export const payoutStatusEnum = pgEnum("payout_status", ["queued", "pending", "success", "failed", "reversed"]);

export const conversationStatusEnum = pgEnum("conversation_status", ["active", "archived", "locked"]);
export const messageTypeEnum = pgEnum("message_type", [
  "text",
  "image",
  "file",
  "system_event",
  "price_offer",
]);

export const disputeReasonEnum = pgEnum("dispute_reason", [
  "work_incomplete",
  "poor_quality",
  "no_show",
  "payment_issue",
  "scope_creep",
  "harassment",
  "other",
]);
export const disputeStatusEnum = pgEnum("dispute_status", [
  "open",
  "under_review",
  "awaiting_evidence",
  "resolved_release",
  "resolved_refund",
  "resolved_split",
  "closed",
]);
export const reportTargetTypeEnum = pgEnum("report_target_type", ["task", "user", "message", "review"]);
export const reportStatusEnum = pgEnum("report_status", ["pending", "reviewing", "action_taken", "dismissed"]);
export const moderationActionEnum = pgEnum("moderation_action", [
  "warning",
  "task_removed",
  "temp_suspend",
  "permanent_ban",
  "unban",
]);

export const announcementPriorityEnum = pgEnum("announcement_priority", ["info", "warning", "urgent"]);
export const announcementAudienceEnum = pgEnum("announcement_audience", ["all", "workers", "posters"]);
export const blogStatusEnum = pgEnum("blog_status", ["draft", "published", "archived"]);
export const errorLevelEnum = pgEnum("error_level", ["error", "fatal"]);
export const errorSourceEnum = pgEnum("error_source", ["http", "socket", "worker", "webhook", "db", "process"]);
