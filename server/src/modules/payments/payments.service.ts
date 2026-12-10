import { randomUUID } from "node:crypto";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { env } from "../../config/env";
import { db, withTransaction } from "../../db";
import {
  escrowHolds,
  notifications,
  payoutAccounts,
  payouts,
  profiles,
  tasks,
  taskStatusHistory,
  transactions,
  wallets,
  webhookEvents,
} from "../../db/schema";
import { recordAudit } from "../../lib/audit";
import { verifyHmacSha512 } from "../../lib/crypto";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  UnprocessableEntityError,
} from "../../lib/errors";
import { externalFetchJson } from "../../lib/httpClient";
import { logger, persistErrorLog } from "../../lib/logger";
import { sendTelegramAlert } from "../../lib/telegram";
import { realtimeEmitter } from "../../realtime/emitter";

interface PaystackInitResponse {
  status: boolean;
  message: string;
  data: {
    authorization_url: string;
    access_code: string;
    reference: string;
  };
}

interface PaystackVerifyResponse {
  status: boolean;
  message: string;
  data: {
    status: string;
    reference: string;
    amount: number;
    currency: string;
    channel?: string;
    paid_at?: string;
    [key: string]: unknown;
  };
}

interface PaystackRecipientResponse {
  status: boolean;
  message: string;
  data: {
    recipient_code: string;
  };
}

interface PaystackTransferResponse {
  status: boolean;
  message: string;
  data: {
    transfer_code: string;
    reference: string;
    status: string;
  };
}

function isPaystackConfigured(): boolean {
  return Boolean(env.PAYSTACK_SECRET_KEY && !env.PAYSTACK_SECRET_KEY.includes("replace_me"));
}

export async function initializePaystackEscrow(
  payerId: string,
  payerEmail: string,
  input: { taskId: string; milestoneId?: string; email?: string; callbackUrl?: string },
) {
  const [task] = await db.select().from(tasks).where(eq(tasks.id, input.taskId)).limit(1);
  if (!task) throw new NotFoundError("Task not found");
  if (task.postedBy !== payerId) {
    throw new ForbiddenError("Only the task poster can fund escrow");
  }

  const [escrow] = await db
    .select()
    .from(escrowHolds)
    .where(
      and(
        eq(escrowHolds.taskId, input.taskId),
        eq(escrowHolds.status, "awaiting_payment"),
      ),
    )
    .orderBy(desc(escrowHolds.createdAt))
    .limit(1);

  if (!escrow) {
    throw new UnprocessableEntityError("No awaiting escrow hold found for this task", "NO_AWAITING_ESCROW");
  }

  if (!isPaystackConfigured()) {
    throw new BadRequestError("PAYSTACK_SECRET_KEY is not configured on the server", "PAYSTACK_NOT_CONFIGURED");
  }

  const amountMinor = Math.round(Number(escrow.grossAmount) * 100);
  const reference = `wink_${task.id.slice(0, 8)}_${Date.now()}_${randomUUID().slice(0, 4)}`;
  const email = input.email ?? payerEmail;

  const paystackRes = await externalFetchJson<PaystackInitResponse>(
    "https://api.paystack.co/transaction/initialize",
    {
      serviceName: "paystack",
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        reference,
        amount: amountMinor,
        currency: escrow.currency,
        callback_url: input.callbackUrl ?? env.PAYSTACK_CALLBACK_URL,
        metadata: {
          task_id: task.id,
          escrow_id: escrow.id,
          payer_id: payerId,
          payee_id: escrow.payeeId,
        },
      }),
    },
  );

  await db.insert(transactions).values({
    escrowId: escrow.id,
    taskId: task.id,
    payerId,
    payeeId: escrow.payeeId,
    kind: "escrow_fund",
    direction: "debit",
    amount: escrow.grossAmount,
    feeAmount: "0.00",
    currency: escrow.currency,
    paystackReference: reference,
    paystackAccessCode: paystackRes.data.access_code,
    idempotencyKey: `init:${reference}`,
    status: "pending",
    metadata: { authorization_url: paystackRes.data.authorization_url },
  });

  return {
    authorizationUrl: paystackRes.data.authorization_url,
    accessCode: paystackRes.data.access_code,
    reference,
    amount: Number(escrow.grossAmount),
    currency: escrow.currency,
  };
}

export async function applyChargeSuccess(reference: string, paystackData: Record<string, unknown>) {
  const outcome = await withTransaction(async (tx) => {
    const lockedTxnRows = await tx.execute(
      sql`SELECT * FROM transactions WHERE paystack_reference = ${reference} FOR UPDATE`,
    );
    const txn = lockedTxnRows.rows[0] as
      | {
          id: string;
          escrow_id: string | null;
          task_id: string | null;
          payer_id: string;
          payee_id: string | null;
          amount: string;
          currency: "GHS" | "USD";
          status: string;
        }
      | undefined;

    if (!txn) {
      logger.warn({ reference }, "Paystack charge.success for unknown transaction reference");
      return null;
    }

    if (txn.status === "success") {
      return { alreadyProcessed: true, taskId: txn.task_id, payeeId: txn.payee_id, payerId: txn.payer_id };
    }

    const paidMinor = typeof paystackData.amount === "number" ? paystackData.amount : 0;
    const paidCurrency = String(paystackData.currency ?? "").toUpperCase();
    const expectedMinor = Math.round(Number(txn.amount) * 100);

    if (paidMinor < expectedMinor || (paidCurrency && paidCurrency !== txn.currency)) {
      await tx
        .update(transactions)
        .set({
          status: "failed",
          failureReason: `Mismatch: expected ${expectedMinor} ${txn.currency}, got ${paidMinor} ${paidCurrency}`,
          metadata: paystackData,
        })
        .where(eq(transactions.id, txn.id));

      logger.error({ reference, paidMinor, paidCurrency, expectedMinor, expectedCurrency: txn.currency }, "Paystack amount/currency mismatch");
      void sendTelegramAlert({
        level: "error",
        source: "webhook",
        errorCode: "PAYSTACK_AMOUNT_MISMATCH",
        message: `Ref ${reference}: expected ${expectedMinor} ${txn.currency}, received ${paidMinor} ${paidCurrency}`,
      });
      throw new ConflictError("Payment amount or currency mismatch", "PAYMENT_MISMATCH");
    }

    await tx
      .update(transactions)
      .set({ status: "success", metadata: paystackData })
      .where(eq(transactions.id, txn.id));

    if (txn.escrow_id) {
      await tx
        .update(escrowHolds)
        .set({ status: "funded", fundedAt: new Date() })
        .where(and(eq(escrowHolds.id, txn.escrow_id), eq(escrowHolds.status, "awaiting_payment")));
    }

    if (txn.task_id) {
      await tx
        .update(tasks)
        .set({ status: "in_progress", startedAt: new Date() })
        .where(and(eq(tasks.id, txn.task_id), eq(tasks.status, "awaiting_payment")));

      await tx.insert(taskStatusHistory).values({
        taskId: txn.task_id,
        fromStatus: "awaiting_payment",
        toStatus: "in_progress",
        changedBy: txn.payer_id,
        reason: `Escrow funded via Paystack (${reference})`,
      });
    }

    // Track escrow held in payer wallet
    await tx
      .update(wallets)
      .set({ escrowHeldBalance: sql`${wallets.escrowHeldBalance} + ${txn.amount}` })
      .where(and(eq(wallets.userId, txn.payer_id), eq(wallets.currency, txn.currency)));

    if (txn.payee_id) {
      await tx.insert(notifications).values({
        userId: txn.payee_id,
        type: "escrow.funded",
        title: "Escrow funded — start work!",
        body: `Payment of ${txn.currency} ${txn.amount} is locked in escrow. You can begin work now.`,
        link: txn.task_id ? `/tasks/${txn.task_id}` : "/dashboard",
      });
    }

    await recordAudit(
      {
        actorId: txn.payer_id,
        action: "escrow.funded",
        entityType: "escrow",
        entityId: txn.escrow_id ?? txn.id,
        afterState: { reference, amount: txn.amount, currency: txn.currency },
      },
      tx,
    );

    return { alreadyProcessed: false, taskId: txn.task_id, payeeId: txn.payee_id, payerId: txn.payer_id };
  });

  if (outcome && !outcome.alreadyProcessed) {
    if (outcome.taskId) {
      realtimeEmitter.toTask(outcome.taskId, "task:updated", { taskId: outcome.taskId, status: "in_progress" });
    }
    if (outcome.payeeId) {
      realtimeEmitter.toUser(outcome.payeeId, "escrow:updated", { status: "funded", taskId: outcome.taskId });
    }
    realtimeEmitter.toUser(outcome.payerId, "escrow:updated", { status: "funded", taskId: outcome.taskId });
  }

  return outcome;
}

export async function verifyPaystackTransaction(reference: string, callerId: string) {
  const [txn] = await db
    .select()
    .from(transactions)
    .where(eq(transactions.paystackReference, reference))
    .limit(1);

  if (!txn) throw new NotFoundError("Transaction not found");
  if (txn.payerId !== callerId && txn.payeeId !== callerId) {
    throw new ForbiddenError();
  }

  if (!isPaystackConfigured()) {
    throw new BadRequestError("PAYSTACK_SECRET_KEY is not configured", "PAYSTACK_NOT_CONFIGURED");
  }

  const verifyRes = await externalFetchJson<PaystackVerifyResponse>(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      serviceName: "paystack",
      headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}` },
    },
  );

  if (verifyRes.data.status === "success") {
    await applyChargeSuccess(reference, verifyRes.data);
  } else if (verifyRes.data.status === "failed") {
    await db
      .update(transactions)
      .set({ status: "failed", metadata: verifyRes.data })
      .where(and(eq(transactions.paystackReference, reference), eq(transactions.status, "pending")));
  }

  return {
    reference,
    status: verifyRes.data.status,
    amount: verifyRes.data.amount / 100,
    currency: verifyRes.data.currency,
  };
}

export async function handlePaystackWebhook(rawBody: Buffer, signature: string) {
  const secret = env.PAYSTACK_SECRET_KEY;
  const signatureValid = Boolean(secret && verifyHmacSha512(rawBody, signature, secret));

  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(rawBody.toString("utf8")) as Record<string, unknown>;
  } catch {
    throw new BadRequestError("Invalid webhook JSON", "INVALID_JSON");
  }

  const eventType = String(payload.event ?? "unknown");
  const data = (payload.data ?? {}) as Record<string, unknown>;
  const reference = typeof data.reference === "string" ? data.reference : null;

  const [eventRecord] = await db
    .insert(webhookEvents)
    .values({
      provider: "paystack",
      eventType,
      reference,
      signatureValid,
      payload,
      processed: false,
    })
    .returning({ id: webhookEvents.id });

  if (!signatureValid) {
    logger.error({ eventType, reference }, "Invalid Paystack webhook signature rejected");
    void persistErrorLog({
      level: "error",
      source: "webhook",
      errorCode: "INVALID_PAYSTACK_SIGNATURE",
      message: `Invalid Paystack signature for event ${eventType} ref ${reference ?? "n/a"}`,
    });
    void sendTelegramAlert({
      level: "error",
      source: "webhook",
      errorCode: "INVALID_PAYSTACK_SIGNATURE",
      message: `Invalid Paystack webhook signature (${eventType})`,
    });
    throw new UnauthorizedError("Invalid webhook signature", "INVALID_SIGNATURE");
  }

  try {
    if (eventType === "charge.success" && reference) {
      await applyChargeSuccess(reference, data);
    } else if (eventType === "charge.failed" && reference) {
      await db
        .update(transactions)
        .set({ status: "failed", metadata: data })
        .where(and(eq(transactions.paystackReference, reference), eq(transactions.status, "pending")));
    } else if (eventType === "transfer.success" && reference) {
      await finalizePayoutStatus(reference, "success");
    } else if ((eventType === "transfer.failed" || eventType === "transfer.reversed") && reference) {
      await finalizePayoutStatus(reference, eventType === "transfer.reversed" ? "reversed" : "failed", String(data.reason ?? "Transfer failed"));
    }

    await db
      .update(webhookEvents)
      .set({ processed: true, processedAt: new Date() })
      .where(eq(webhookEvents.id, eventRecord!.id));
  } catch (err) {
    await db
      .update(webhookEvents)
      .set({
        processingError: err instanceof Error ? err.message : String(err),
        retryCount: sql`${webhookEvents.retryCount} + 1`,
      })
      .where(eq(webhookEvents.id, eventRecord!.id));
    throw err;
  }
}

export async function releaseEscrowByTaskOrId(
  target: { taskId?: string; escrowId?: string },
  actorId: string | null,
  options: { isAutoRelease?: boolean; isAdmin?: boolean } = {},
) {
  const outcome = await withTransaction(async (tx) => {
    const whereClause = target.escrowId
      ? sql`id = ${target.escrowId}`
      : sql`task_id = ${target.taskId}`;

    const lockedRows = await tx.execute(
      sql`SELECT * FROM escrow_holds WHERE ${whereClause} AND status IN ('funded', 'release_requested') ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
    );
    const escrow = lockedRows.rows[0] as
      | {
          id: string;
          task_id: string;
          payer_id: string;
          payee_id: string;
          gross_amount: string;
          platform_fee_amount: string;
          net_worker_amount: string;
          currency: "GHS" | "USD";
          status: string;
        }
      | undefined;

    if (!escrow) {
      throw new NotFoundError("No funded escrow hold eligible for release", "ESCROW_NOT_RELEASABLE");
    }

    if (!options.isAutoRelease && !options.isAdmin && actorId !== escrow.payer_id) {
      throw new ForbiddenError("Only the task poster can release escrow");
    }

    await tx
      .update(escrowHolds)
      .set({ status: "released", releasedAt: new Date() })
      .where(eq(escrowHolds.id, escrow.id));

    // Credit worker wallet & release payer's held escrow balance
    await tx
      .insert(wallets)
      .values({
        userId: escrow.payee_id,
        currency: escrow.currency,
        availableBalance: escrow.net_worker_amount,
        totalEarned: escrow.net_worker_amount,
      })
      .onConflictDoUpdate({
        target: [wallets.userId, wallets.currency],
        set: {
          availableBalance: sql`${wallets.availableBalance} + ${escrow.net_worker_amount}`,
          totalEarned: sql`${wallets.totalEarned} + ${escrow.net_worker_amount}`,
        },
      });

    await tx
      .update(wallets)
      .set({
        escrowHeldBalance: sql`GREATEST(0, ${wallets.escrowHeldBalance} - ${escrow.gross_amount})`,
        totalSpent: sql`${wallets.totalSpent} + ${escrow.gross_amount}`,
      })
      .where(and(eq(wallets.userId, escrow.payer_id), eq(wallets.currency, escrow.currency)));

    await tx.insert(transactions).values([
      {
        escrowId: escrow.id,
        taskId: escrow.task_id,
        payerId: escrow.payer_id,
        payeeId: escrow.payee_id,
        kind: "escrow_release",
        direction: "credit",
        amount: escrow.net_worker_amount,
        feeAmount: escrow.platform_fee_amount,
        currency: escrow.currency,
        idempotencyKey: `release:${escrow.id}`,
        status: "success",
        metadata: { autoReleased: Boolean(options.isAutoRelease) },
      },
      {
        escrowId: escrow.id,
        taskId: escrow.task_id,
        payerId: escrow.payer_id,
        kind: "platform_fee",
        direction: "debit",
        amount: escrow.platform_fee_amount,
        currency: escrow.currency,
        idempotencyKey: `fee:${escrow.id}`,
        status: "success",
      },
    ]);

    await tx
      .update(tasks)
      .set({ status: "completed", completedAt: new Date() })
      .where(eq(tasks.id, escrow.task_id));

    await tx.insert(taskStatusHistory).values({
      taskId: escrow.task_id,
      fromStatus: "submitted_for_review",
      toStatus: "completed",
      changedBy: actorId,
      reason: options.isAutoRelease ? "72h auto-release completed" : "Poster approved & released escrow",
    });

    await tx
      .update(profiles)
      .set({ tasksCompletedCount: sql`${profiles.tasksCompletedCount} + 1` })
      .where(eq(profiles.userId, escrow.payee_id));

    await tx.insert(notifications).values({
      userId: escrow.payee_id,
      type: "escrow.released",
      title: "Escrow released to your wallet!",
      body: `${escrow.currency} ${escrow.net_worker_amount} has been credited to your available wallet balance.`,
      link: "/dashboard",
    });

    await recordAudit(
      {
        actorId,
        action: options.isAutoRelease ? "escrow.auto_released" : "escrow.released",
        entityType: "escrow",
        entityId: escrow.id,
        afterState: { netWorkerAmount: escrow.net_worker_amount, fee: escrow.platform_fee_amount },
      },
      tx,
    );

    return escrow;
  });

  realtimeEmitter.toUser(outcome.payee_id, "escrow:updated", { status: "released", taskId: outcome.task_id });
  realtimeEmitter.toTask(outcome.task_id, "task:updated", { taskId: outcome.task_id, status: "completed" });
  return outcome;
}

export async function getWalletSummary(userId: string) {
  const [userWallets, accounts, recentPayouts] = await Promise.all([
    db.select().from(wallets).where(eq(wallets.userId, userId)),
    db.select().from(payoutAccounts).where(eq(payoutAccounts.userId, userId)),
    db.select().from(payouts).where(eq(payouts.userId, userId)).orderBy(desc(payouts.requestedAt)).limit(20),
  ]);

  return { wallets: userWallets, payoutAccounts: accounts, payouts: recentPayouts };
}

export async function listTransactions(userId: string) {
  return db
    .select()
    .from(transactions)
    .where(or(eq(transactions.payerId, userId), eq(transactions.payeeId, userId)))
    .orderBy(desc(transactions.createdAt))
    .limit(50);
}

export async function addPayoutAccount(
  userId: string,
  input: {
    accountType: "bank" | "mobile_money";
    bankCode: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    currency: "GHS" | "USD";
    isDefault: boolean;
  },
) {
  let recipientCode = `rcp_local_${randomUUID().slice(0, 12)}`;

  if (isPaystackConfigured()) {
    const res = await externalFetchJson<PaystackRecipientResponse>(
      "https://api.paystack.co/transferrecipient",
      {
        serviceName: "paystack",
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: input.accountType === "mobile_money" ? "mobile_money" : "ghipss",
          name: input.accountName,
          account_number: input.accountNumber,
          bank_code: input.bankCode,
          currency: input.currency,
        }),
      },
    );
    recipientCode = res.data.recipient_code;
  }

  return withTransaction(async (tx) => {
    if (input.isDefault) {
      await tx.update(payoutAccounts).set({ isDefault: false }).where(eq(payoutAccounts.userId, userId));
    }

    const [created] = await tx
      .insert(payoutAccounts)
      .values({
        userId,
        accountType: input.accountType,
        bankCode: input.bankCode,
        bankName: input.bankName,
        accountNumberLast4: input.accountNumber.slice(-4),
        accountName: input.accountName,
        currency: input.currency,
        paystackRecipientCode: recipientCode,
        isDefault: input.isDefault,
      })
      .returning();

    return created!;
  });
}

export async function requestWithdrawal(
  userId: string,
  input: { payoutAccountId: string; amount: number; currency: "GHS" | "USD" },
) {
  const [account] = await db
    .select()
    .from(payoutAccounts)
    .where(and(eq(payoutAccounts.id, input.payoutAccountId), eq(payoutAccounts.userId, userId)))
    .limit(1);

  if (!account) throw new NotFoundError("Payout account not found");
  if (account.currency !== input.currency) {
    throw new BadRequestError(`Payout account is configured for ${account.currency}, not ${input.currency}`);
  }

  const reference = `wink_wd_${userId.slice(0, 8)}_${Date.now()}`;

  const payoutRecord = await withTransaction(async (tx) => {
    const lockedWallet = await tx.execute(
      sql`SELECT * FROM wallets WHERE user_id = ${userId} AND currency = ${input.currency} FOR UPDATE`,
    );
    const wallet = lockedWallet.rows[0] as
      | { id: string; available_balance: string }
      | undefined;

    if (!wallet || Number(wallet.available_balance) < input.amount) {
      throw new UnprocessableEntityError("Insufficient available wallet balance", "INSUFFICIENT_BALANCE");
    }

    const amountStr = input.amount.toFixed(2);
    await tx
      .update(wallets)
      .set({
        availableBalance: sql`${wallets.availableBalance} - ${amountStr}`,
        pendingPayoutBalance: sql`${wallets.pendingPayoutBalance} + ${amountStr}`,
      })
      .where(eq(wallets.id, wallet.id));

    const [payout] = await tx
      .insert(payouts)
      .values({
        userId,
        walletId: wallet.id,
        payoutAccountId: account.id,
        amount: amountStr,
        currency: input.currency,
        paystackReference: reference,
        status: "queued",
      })
      .returning();

    await tx.insert(transactions).values({
      walletId: wallet.id,
      payerId: userId,
      kind: "payout",
      direction: "debit",
      amount: amountStr,
      currency: input.currency,
      paystackReference: reference,
      idempotencyKey: `payout:${reference}`,
      status: "pending",
    });

    return payout!;
  });

  if (isPaystackConfigured()) {
    try {
      const transfer = await externalFetchJson<PaystackTransferResponse>(
        "https://api.paystack.co/transfer",
        {
          serviceName: "paystack",
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            source: "balance",
            amount: Math.round(input.amount * 100),
            recipient: account.paystackRecipientCode,
            reference,
            reason: "Wink wallet withdrawal",
          }),
        },
      );
      await db
        .update(payouts)
        .set({ status: "pending", paystackTransferCode: transfer.data.transfer_code })
        .where(eq(payouts.id, payoutRecord.id));
    } catch (err) {
      await finalizePayoutStatus(reference, "failed", err instanceof Error ? err.message : "Transfer init failed");
      throw err;
    }
  }

  return payoutRecord;
}

async function finalizePayoutStatus(
  reference: string,
  status: "success" | "failed" | "reversed",
  failureReason?: string,
) {
  await withTransaction(async (tx) => {
    const locked = await tx.execute(
      sql`SELECT * FROM payouts WHERE paystack_reference = ${reference} FOR UPDATE`,
    );
    const payout = locked.rows[0] as
      | { id: string; wallet_id: string; user_id: string; amount: string; status: string }
      | undefined;

    if (!payout || payout.status === status) return;

    await tx
      .update(payouts)
      .set({ status, failureReason: failureReason ?? null, processedAt: new Date() })
      .where(eq(payouts.id, payout.id));

    if (status === "success") {
      await tx
        .update(wallets)
        .set({ pendingPayoutBalance: sql`GREATEST(0, ${wallets.pendingPayoutBalance} - ${payout.amount})` })
        .where(eq(wallets.id, payout.wallet_id));
      await tx
        .update(transactions)
        .set({ status: "success" })
        .where(eq(transactions.paystackReference, reference));
    } else {
      // Refund failed/reversed withdrawal back to available_balance
      await tx
        .update(wallets)
        .set({
          pendingPayoutBalance: sql`GREATEST(0, ${wallets.pendingPayoutBalance} - ${payout.amount})`,
          availableBalance: sql`${wallets.availableBalance} + ${payout.amount}`,
        })
        .where(eq(wallets.id, payout.wallet_id));
      await tx
        .update(transactions)
        .set({ status: status === "reversed" ? "reversed" : "failed", failureReason: failureReason ?? null })
        .where(eq(transactions.paystackReference, reference));
    }
  });
}
