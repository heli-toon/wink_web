import { env } from "../config/env";
import { requestContext } from "./context";

export interface TelegramAlertPayload {
  level: "error" | "fatal" | "warn";
  source: string;
  errorCode?: string;
  message: string;
  httpMethod?: string;
  httpPath?: string;
  httpStatus?: number;
  stack?: string;
}

const lastSentByFingerprint = new Map<string, number>();

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Sends rate-limited operational alerts to a configured Telegram chat.
 * Never throws so alerting issues cannot cascade into request failures.
 */
export async function sendTelegramAlert(payload: TelegramAlertPayload): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_ALERT_CHAT_ID) return;

  const fingerprint = `${payload.level}:${payload.source}:${payload.errorCode ?? ""}:${payload.httpPath ?? ""}:${payload.message.slice(0, 80)}`;
  const now = Date.now();
  const prev = lastSentByFingerprint.get(fingerprint);
  if (prev && now - prev < env.TELEGRAM_ALERT_COOLDOWN_MS) {
    return;
  }
  lastSentByFingerprint.set(fingerprint, now);

  // Prevent unbounded memory growth on long-running processes
  if (lastSentByFingerprint.size > 500) {
    const oldestKey = lastSentByFingerprint.keys().next().value;
    if (oldestKey) lastSentByFingerprint.delete(oldestKey);
  }

  const ctx = requestContext.get();
  const icon = payload.level === "fatal" ? "🚨" : payload.level === "error" ? "🔴" : "🟠";
  const lines = [
    `${icon} <b>Wink API [${escapeHtml(env.NODE_ENV.toUpperCase())}]</b>`,
    `<b>Source:</b> ${escapeHtml(payload.source)} | <b>Code:</b> ${escapeHtml(payload.errorCode ?? "UNKNOWN")}`,
  ];
  if (ctx?.requestId) lines.push(`<b>Request ID:</b> <code>${escapeHtml(ctx.requestId)}</code>`);
  if (ctx?.userId) lines.push(`<b>User ID:</b> <code>${escapeHtml(ctx.userId)}</code>`);
  if (payload.httpMethod || payload.httpPath) {
    lines.push(
      `<b>Route:</b> <code>${escapeHtml(payload.httpMethod ?? "")} ${escapeHtml(payload.httpPath ?? "")}</code> (${payload.httpStatus ?? 500})`,
    );
  }
  lines.push(`<b>Message:</b> ${escapeHtml(payload.message.slice(0, 500))}`);
  if (payload.stack) {
    lines.push(`<pre>${escapeHtml(payload.stack.split("\n").slice(0, 6).join("\n").slice(0, 900))}</pre>`);
  }

  try {
    const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: env.TELEGRAM_ALERT_CHAT_ID,
        text: lines.join("\n"),
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Swallow alert transport errors intentionally
  }
}
