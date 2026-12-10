import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate";
import { paymentRateLimiter } from "../../middleware/rateLimit";
import { getParam, validate } from "../../middleware/validate";
import {
  createPayoutAccountSchema,
  initializePaystackSchema,
  requestPayoutSchema,
} from "./payments.schemas";
import * as paymentsService from "./payments.service";

export const paymentsRouter = Router();
export const webhooksRouter = Router();

const uuidParam = z.object({ id: z.string().uuid() });

paymentsRouter.post(
  "/paystack/initialize",
  authenticate,
  paymentRateLimiter,
  validate({ body: initializePaystackSchema }),
  async (req, res) => {
    const data = await paymentsService.initializePaystackEscrow(
      req.user!.id,
      req.user!.email,
      req.body,
    );
    res.json({ success: true, data });
  },
);

paymentsRouter.get(
  "/paystack/verify/:reference",
  authenticate,
  paymentRateLimiter,
  async (req, res) => {
    const data = await paymentsService.verifyPaystackTransaction(getParam(req, "reference"), req.user!.id);
    res.json({ success: true, data });
  },
);

paymentsRouter.post(
  "/tasks/:id/complete",
  authenticate,
  paymentRateLimiter,
  validate({ params: uuidParam }),
  async (req, res) => {
    const isAdmin = req.user!.roles.includes("admin");
    const data = await paymentsService.releaseEscrowByTaskOrId(
      { taskId: getParam(req) },
      req.user!.id,
      { isAdmin },
    );
    res.json({ success: true, data });
  },
);

paymentsRouter.get("/wallet", authenticate, async (req, res) => {
  const data = await paymentsService.getWalletSummary(req.user!.id);
  res.json({ success: true, data });
});

paymentsRouter.get("/transactions", authenticate, async (req, res) => {
  const data = await paymentsService.listTransactions(req.user!.id);
  res.json({ success: true, data });
});

paymentsRouter.post(
  "/payout-accounts",
  authenticate,
  validate({ body: createPayoutAccountSchema }),
  async (req, res) => {
    const data = await paymentsService.addPayoutAccount(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  },
);

paymentsRouter.post(
  "/payouts",
  authenticate,
  paymentRateLimiter,
  validate({ body: requestPayoutSchema }),
  async (req, res) => {
    const data = await paymentsService.requestWithdrawal(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  },
);

webhooksRouter.post("/paystack", async (req, res) => {
  const rawBody = req.body as Buffer;
  const signature = req.header("x-paystack-signature") ?? "";
  await paymentsService.handlePaystackWebhook(rawBody, signature);
  res.json({ received: true });
});
