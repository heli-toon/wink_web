import { ExternalGatewayError } from "./errors";
import { logger } from "./logger";

export interface HttpClientOptions extends RequestInit {
  serviceName: string;
  timeoutMs?: number;
}

/**
 * Instrumented fetch wrapper that logs latency, HTTP status, and error payloads
 * for external APIs like Paystack while preserving request correlation IDs.
 */
export async function externalFetchJson<T>(url: string, options: HttpClientOptions): Promise<T> {
  const { serviceName, timeoutMs = 15000, ...init } = options;
  const startedAt = performance.now();

  try {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const durationMs = Math.round(performance.now() - startedAt);
    const text = await response.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = { raw: text.slice(0, 500) };
    }

    if (!response.ok) {
      logger.error(
        {
          serviceName,
          url,
          method: init.method ?? "GET",
          status: response.status,
          durationMs,
          responseBody: parsed,
        },
        `${serviceName} returned non-2xx response`,
      );
      const errMsg =
        (parsed as { message?: string } | null)?.message ??
        `${serviceName} failed with status ${response.status}`;
      throw new ExternalGatewayError(errMsg, `${serviceName.toUpperCase()}_ERROR`, {
        status: response.status,
      });
    }

    logger.info(
      { serviceName, url, method: init.method ?? "GET", status: response.status, durationMs },
      `${serviceName} request succeeded`,
    );

    return parsed as T;
  } catch (err) {
    if (err instanceof ExternalGatewayError) throw err;
    const durationMs = Math.round(performance.now() - startedAt);
    logger.error(
      { err, serviceName, url, method: init.method ?? "GET", durationMs },
      `${serviceName} network/timeout error`,
    );
    throw new ExternalGatewayError(
      `Failed to reach ${serviceName}`,
      `${serviceName.toUpperCase()}_UNREACHABLE`,
    );
  }
}
