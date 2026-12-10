import { randomUUID } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { ACCOUNT_LOCK_MINUTES, MAX_FAILED_LOGIN_ATTEMPTS } from "../../config/constants";
import { env } from "../../config/env";
import { db, withTransaction } from "../../db";
import {
  authTokens,
  notificationPreferences,
  profiles,
  refreshTokens,
  userRoles,
  users,
  wallets,
} from "../../db/schema";
import { recordAudit } from "../../lib/audit";
import { requestContext } from "../../lib/context";
import { generateOpaqueToken, hashPassword, sha256, verifyPassword } from "../../lib/crypto";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "../../lib/errors";
import { logger } from "../../lib/logger";
import { sendTelegramAlert } from "../../lib/telegram";
import { signAccessToken, type AppRole } from "../../middleware/authenticate";

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

function buildUsername(email: string, provided?: string): string {
  if (provided) return provided.toLowerCase();
  const base = email.split("@")[0]?.replace(/[^a-zA-Z0-9_]/g, "") || "user";
  const suffix = randomUUID().slice(0, 6);
  return `${base.slice(0, 20)}_${suffix}`.toLowerCase();
}

async function issueSessionTokens(
  userId: string,
  email: string,
  roles: AppRole[],
  meta: { platform?: "web" | "ios" | "android" | "unknown"; deviceLabel?: string; familyId?: string },
) {
  const ctx = requestContext.get();
  const accessToken = signAccessToken({ sub: userId, email, roles });
  const rawRefresh = generateOpaqueToken(40);
  const refreshHash = sha256(rawRefresh);
  const familyId = meta.familyId ?? randomUUID();
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 86_400_000);

  const [created] = await db
    .insert(refreshTokens)
    .values({
      userId,
      tokenHash: refreshHash,
      familyId,
      platform: meta.platform ?? "unknown",
      deviceLabel: meta.deviceLabel ?? null,
      ipAddress: ctx?.ip ?? null,
      userAgent: ctx?.userAgent ?? null,
      expiresAt,
    })
    .returning({ id: refreshTokens.id });

  return {
    tokenRecordId: created!.id,
    tokens: {
      accessToken,
      refreshToken: rawRefresh,
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    } satisfies AuthTokensResponse,
  };
}

export async function registerUser(input: {
  displayName: string;
  email: string;
  password: string;
  username?: string;
  accountMode: "client" | "worker" | "both";
  preferredCurrency: "GHS" | "USD";
  platform: "web" | "ios" | "android" | "unknown";
  deviceLabel?: string;
}) {
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  if (existing) {
    throw new ConflictError("An account with this email already exists", "EMAIL_TAKEN");
  }

  const passwordHash = await hashPassword(input.password);
  const username = buildUsername(input.email, input.username);

  const created = await withTransaction(async (tx) => {
    const [userRow] = await tx
      .insert(users)
      .values({
        email: input.email,
        passwordHash,
        status: "active",
        emailVerifiedAt: new Date(),
      })
      .returning({ id: users.id, email: users.email, status: users.status, createdAt: users.createdAt });

    const userId = userRow!.id;

    const [profileRow] = await tx
      .insert(profiles)
      .values({
        userId,
        username,
        displayName: input.displayName,
        accountMode: input.accountMode,
        preferredCurrency: input.preferredCurrency,
      })
      .returning();

    await tx.insert(userRoles).values({ userId, role: "user" });
    await tx.insert(notificationPreferences).values({ userId });
    await tx.insert(wallets).values([
      { userId, currency: "GHS" },
      { userId, currency: "USD" },
    ]);

    await recordAudit(
      {
        actorId: userId,
        actorRole: "user",
        action: "auth.register",
        entityType: "user",
        entityId: userId,
        afterState: { email: input.email, username },
      },
      tx,
    );

    return { user: userRow!, profile: profileRow! };
  });

  const roles: AppRole[] = ["user"];
  const { tokens } = await issueSessionTokens(created.user.id, created.user.email, roles, {
    platform: input.platform,
    deviceLabel: input.deviceLabel,
  });

  logger.info({ userId: created.user.id }, "User registered");

  return {
    user: { id: created.user.id, email: created.user.email, roles },
    profile: created.profile,
    ...tokens,
  };
}

export async function loginUser(input: {
  email: string;
  password: string;
  platform: "web" | "ios" | "android" | "unknown";
  deviceLabel?: string;
}) {
  const ctx = requestContext.get();
  const [userRow] = await db
    .select()
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  if (!userRow || userRow.status === "deleted") {
    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }

  if (userRow.status === "banned" || userRow.status === "suspended") {
    throw new ForbiddenError(`Account is ${userRow.status}`, "ACCOUNT_RESTRICTED");
  }

  if (userRow.lockedUntil && userRow.lockedUntil.getTime() > Date.now()) {
    throw new ForbiddenError("Account temporarily locked due to failed login attempts", "ACCOUNT_LOCKED");
  }

  const valid = await verifyPassword(input.password, userRow.passwordHash);
  if (!valid) {
    const nextAttempts = userRow.failedLoginAttempts + 1;
    const lockedUntil =
      nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS
        ? new Date(Date.now() + ACCOUNT_LOCK_MINUTES * 60_000)
        : null;

    await db
      .update(users)
      .set({
        failedLoginAttempts: nextAttempts,
        lockedUntil,
      })
      .where(eq(users.id, userRow.id));

    logger.warn({ userId: userRow.id, attempts: nextAttempts }, "Failed login attempt");
    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }

  await db
    .update(users)
    .set({
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
      lastLoginIp: ctx?.ip ?? null,
    })
    .where(eq(users.id, userRow.id));

  const rolesRows = await db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.userId, userRow.id));
  const roles = rolesRows.map((r) => r.role as AppRole);

  const [profileRow] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userRow.id))
    .limit(1);

  const { tokens } = await issueSessionTokens(
    userRow.id,
    userRow.email,
    roles.length > 0 ? roles : ["user"],
    { platform: input.platform, deviceLabel: input.deviceLabel },
  );

  logger.info({ userId: userRow.id }, "User logged in");

  return {
    user: { id: userRow.id, email: userRow.email, roles: roles.length > 0 ? roles : ["user"] },
    profile: profileRow ?? null,
    ...tokens,
  };
}

export async function refreshSession(rawRefreshToken: string) {
  const tokenHash = sha256(rawRefreshToken);
  const [existing] = await db
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(1);

  if (!existing) {
    throw new UnauthorizedError("Invalid refresh token", "INVALID_REFRESH_TOKEN");
  }

  // Token reuse detection: if already revoked, revoke entire family!
  if (existing.revokedAt) {
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.familyId, existing.familyId), isNull(refreshTokens.revokedAt)));
    logger.warn(
      { userId: existing.userId, familyId: existing.familyId },
      "Refresh token reuse detected — revoked entire token family",
    );
    throw new UnauthorizedError("Refresh token reuse detected; please sign in again", "TOKEN_REUSE_DETECTED");
  }

  if (existing.expiresAt.getTime() <= Date.now()) {
    throw new UnauthorizedError("Refresh token expired", "REFRESH_TOKEN_EXPIRED");
  }

  const [userRow] = await db
    .select({ id: users.id, email: users.email, status: users.status })
    .from(users)
    .where(eq(users.id, existing.userId))
    .limit(1);

  if (!userRow || userRow.status !== "active") {
    throw new UnauthorizedError("Account unavailable", "ACCOUNT_UNAVAILABLE");
  }

  const rolesRows = await db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.userId, userRow.id));
  const roles = rolesRows.map((r) => r.role as AppRole);

  const { tokenRecordId, tokens } = await issueSessionTokens(
    userRow.id,
    userRow.email,
    roles.length > 0 ? roles : ["user"],
    {
      platform: existing.platform,
      deviceLabel: existing.deviceLabel ?? undefined,
      familyId: existing.familyId,
    },
  );

  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date(), replacedById: tokenRecordId })
    .where(eq(refreshTokens.id, existing.id));

  return tokens;
}

export async function logoutSession(rawRefreshToken: string): Promise<void> {
  const tokenHash = sha256(rawRefreshToken);
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.revokedAt)));
}

export async function logoutAllSessions(userId: string): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
}

export async function getMe(userId: string) {
  const [userRow] = await db
    .select({
      id: users.id,
      email: users.email,
      phone: users.phone,
      status: users.status,
      emailVerifiedAt: users.emailVerifiedAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!userRow) throw new NotFoundError("User not found");

  const [profileRow] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  const rolesRows = await db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.userId, userId));

  const walletRows = await db.select().from(wallets).where(eq(wallets.userId, userId));

  return {
    user: { ...userRow, roles: rolesRows.map((r) => r.role) },
    profile: profileRow ?? null,
    wallets: walletRows,
  };
}

export async function requestPasswordReset(email: string) {
  const [userRow] = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!userRow) return;

  const rawToken = generateOpaqueToken(32);
  await db.insert(authTokens).values({
    userId: userRow.id,
    type: "password_reset",
    tokenHash: sha256(rawToken),
    expiresAt: new Date(Date.now() + 60 * 60_000),
  });

  // Email delivery skipped per spec: log reset token in dev/Telegram alert
  logger.info({ userId: userRow.id, resetToken: env.NODE_ENV !== "production" ? rawToken : "[HIDDEN]" }, "Password reset token issued");
  if (env.NODE_ENV !== "production") {
    void sendTelegramAlert({
      level: "warn",
      source: "auth",
      errorCode: "DEV_RESET_TOKEN",
      message: `Password reset token for ${email}: ${rawToken}`,
    });
  }
}

export async function resetPassword(rawToken: string, newPassword: string) {
  const tokenHash = sha256(rawToken);
  const [record] = await db
    .select()
    .from(authTokens)
    .where(
      and(
        eq(authTokens.tokenHash, tokenHash),
        eq(authTokens.type, "password_reset"),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .limit(1);

  if (!record) {
    throw new UnauthorizedError("Invalid or expired password reset token", "INVALID_RESET_TOKEN");
  }

  const passwordHash = await hashPassword(newPassword);
  await withTransaction(async (tx) => {
    await tx.update(users).set({ passwordHash, failedLoginAttempts: 0, lockedUntil: null }).where(eq(users.id, record.userId));
    await tx.update(authTokens).set({ usedAt: new Date() }).where(eq(authTokens.id, record.id));
    await tx.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.userId, record.userId));
  });
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!userRow) throw new NotFoundError("User not found");

  const ok = await verifyPassword(currentPassword, userRow.passwordHash);
  if (!ok) throw new UnauthorizedError("Current password is incorrect", "INVALID_CREDENTIALS");

  const passwordHash = await hashPassword(newPassword);
  await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
}
