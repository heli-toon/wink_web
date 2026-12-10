import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import {
  currencyEnum,
  escrowStatusEnum,
  payoutAccountTypeEnum,
  payoutStatusEnum,
  txnDirectionEnum,
  txnKindEnum,
  txnStatusEnum,
} from "./enums";
import { taskMilestones, tasks } from "./tasks";

export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const wallets = pgTable(
  "wallets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    currency: currencyEnum("currency").notNull().default("GHS"),
    availableBalance: numeric("available_balance", { precision: 14, scale: 2 }).notNull().default("0"),
    escrowHeldBalance: numeric("escrow_held_balance", { precision: 14, scale: 2 }).notNull().default("0"),
    pendingPayoutBalance: numeric("pending_payout_balance", { precision: 14, scale: 2 }).notNull().default("0"),
    totalEarned: numeric("total_earned", { precision: 14, scale: 2 }).notNull().default("0"),
    totalSpent: numeric("total_spent", { precision: 14, scale: 2 }).notNull().default("0"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("wallets_user_currency_idx").on(t.userId, t.currency),
    check("wallets_available_non_neg", sql`${t.availableBalance} >= 0`),
    check("wallets_escrow_non_neg", sql`${t.escrowHeldBalance} >= 0`),
    check("wallets_pending_non_neg", sql`${t.pendingPayoutBalance} >= 0`),
  ],
);

export const payoutAccounts = pgTable(
  "payout_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountType: payoutAccountTypeEnum("account_type").notNull(),
    bankCode: text("bank_code").notNull(),
    bankName: text("bank_name").notNull(),
    accountNumberLast4: text("account_number_last4").notNull(),
    accountName: text("account_name").notNull(),
    currency: currencyEnum("currency").notNull().default("GHS"),
    paystackRecipientCode: text("paystack_recipient_code").notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    isVerified: boolean("is_verified").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("payout_accounts_recipient_idx").on(t.paystackRecipientCode),
    index("payout_accounts_user_idx").on(t.userId),
  ],
);

export const escrowHolds = pgTable(
  "escrow_holds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    milestoneId: uuid("milestone_id").references(() => taskMilestones.id, { onDelete: "set null" }),
    payerId: uuid("payer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    payeeId: uuid("payee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    grossAmount: numeric("gross_amount", { precision: 12, scale: 2 }).notNull(),
    platformFeeRate: numeric("platform_fee_rate", { precision: 5, scale: 4 }).notNull().default("0.0500"),
    platformFeeAmount: numeric("platform_fee_amount", { precision: 12, scale: 2 }).notNull(),
    netWorkerAmount: numeric("net_worker_amount", { precision: 12, scale: 2 }).notNull(),
    currency: currencyEnum("currency").notNull().default("GHS"),
    status: escrowStatusEnum("status").notNull().default("awaiting_payment"),
    fundedAt: timestamp("funded_at", { withTimezone: true }),
    autoReleaseAt: timestamp("auto_release_at", { withTimezone: true }),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("escrow_gross_positive", sql`${t.grossAmount} > 0`),
    index("escrow_task_idx").on(t.taskId),
    index("escrow_status_idx").on(t.status),
  ],
);

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    escrowId: uuid("escrow_id").references(() => escrowHolds.id, { onDelete: "set null" }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    walletId: uuid("wallet_id").references(() => wallets.id, { onDelete: "set null" }),
    payerId: uuid("payer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    payeeId: uuid("payee_id").references(() => users.id, { onDelete: "set null" }),
    kind: txnKindEnum("kind").notNull(),
    direction: txnDirectionEnum("direction").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    feeAmount: numeric("fee_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    currency: currencyEnum("currency").notNull().default("GHS"),
    paystackReference: text("paystack_reference"),
    paystackAccessCode: text("paystack_access_code"),
    idempotencyKey: text("idempotency_key"),
    status: txnStatusEnum("status").notNull().default("pending"),
    failureReason: text("failure_reason"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("transactions_paystack_ref_idx").on(t.paystackReference),
    uniqueIndex("transactions_idempotency_idx").on(t.idempotencyKey),
    index("transactions_payer_idx").on(t.payerId),
    index("transactions_payee_idx").on(t.payeeId),
    index("transactions_task_idx").on(t.taskId),
  ],
);

export const payouts = pgTable(
  "payouts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => wallets.id, { onDelete: "cascade" }),
    payoutAccountId: uuid("payout_account_id")
      .notNull()
      .references(() => payoutAccounts.id, { onDelete: "restrict" }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    fee: numeric("fee", { precision: 12, scale: 2 }).notNull().default("0"),
    currency: currencyEnum("currency").notNull().default("GHS"),
    paystackTransferCode: text("paystack_transfer_code"),
    paystackReference: text("paystack_reference").notNull(),
    status: payoutStatusEnum("status").notNull().default("queued"),
    failureReason: text("failure_reason"),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("payouts_paystack_ref_idx").on(t.paystackReference),
    index("payouts_user_idx").on(t.userId),
  ],
);

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull().default("paystack"),
    eventType: text("event_type").notNull(),
    reference: text("reference"),
    signatureValid: boolean("signature_valid").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    processed: boolean("processed").notNull().default(false),
    processingError: text("processing_error"),
    retryCount: integer("retry_count").notNull().default(0),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [
    index("webhook_events_ref_idx").on(t.reference),
    index("webhook_events_processed_idx").on(t.processed, t.receivedAt),
  ],
);
