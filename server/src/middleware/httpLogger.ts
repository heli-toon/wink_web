import pinoHttp from "pino-http";
import { logger } from "../lib/logger";
import { requestContext } from "../lib/context";

export const httpLogger = pinoHttp({
  logger,
  genReqId: () => requestContext.get()?.requestId ?? "unknown",
  customLogLevel(_req, res, err) {
    if (err || res.statusCode >= 500) return "error";
    if (res.statusCode >= 400) return "warn";
    return "info";
  },
  customSuccessMessage(req, res) {
    return `${req.method} ${req.url} -> ${res.statusCode}`;
  },
  customErrorMessage(req, res, err) {
    return `${req.method} ${req.url} -> ${res.statusCode}: ${err.message}`;
  },
  customAttributeKeys: {
    req: "req",
    res: "res",
    err: "err",
    responseTime: "durationMs",
  },
});
