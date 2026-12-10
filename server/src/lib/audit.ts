import { db, type DbOrTx } from "../db";
import { auditLogs } from "../db/schema";
import { requestContext } from "./context";
import { logger } from "./logger";

export interface AuditInput {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
}

export async function recordAudit(input: AuditInput, executor: DbOrTx = db): Promise<void> {
  const ctx = requestContext.get();
  try {
    await executor.insert(auditLogs).values({
      actorId: input.actorId ?? ctx?.userId ?? null,
      actorRole: input.actorRole ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      beforeState: input.beforeState ?? null,
      afterState: input.afterState ?? null,
      ipAddress: ctx?.ip ?? null,
      userAgent: ctx?.userAgent ?? null,
      requestId: ctx?.requestId ?? null,
    });
  } catch (err) {
    logger.warn({ err, auditAction: input.action }, "Failed to write audit log entry");
  }
}
