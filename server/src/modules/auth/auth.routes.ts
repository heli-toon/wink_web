import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authRateLimiter } from "../../middleware/rateLimit";
import { validate } from "../../middleware/validate";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
} from "./auth.schemas";
import * as authService from "./auth.service";

export const authRouter = Router();

authRouter.post("/register", authRateLimiter, validate({ body: registerSchema }), async (req, res) => {
  const data = await authService.registerUser(req.body);
  res.status(201).json({ success: true, data });
});

authRouter.post("/login", authRateLimiter, validate({ body: loginSchema }), async (req, res) => {
  const data = await authService.loginUser(req.body);
  res.json({ success: true, data });
});

authRouter.post("/refresh", authRateLimiter, validate({ body: refreshSchema }), async (req, res) => {
  const data = await authService.refreshSession(req.body.refreshToken);
  res.json({ success: true, data });
});

authRouter.post("/logout", validate({ body: refreshSchema }), async (req, res) => {
  await authService.logoutSession(req.body.refreshToken);
  res.json({ success: true, data: { loggedOut: true } });
});

authRouter.post("/logout-all", authenticate, async (req, res) => {
  await authService.logoutAllSessions(req.user!.id);
  res.json({ success: true, data: { loggedOutAll: true } });
});

authRouter.get("/me", authenticate, async (req, res) => {
  const data = await authService.getMe(req.user!.id);
  res.json({ success: true, data });
});

authRouter.post(
  "/forgot-password",
  authRateLimiter,
  validate({ body: forgotPasswordSchema }),
  async (req, res) => {
    await authService.requestPasswordReset(req.body.email);
    res.json({ success: true, data: { message: "If an account exists, reset instructions were generated." } });
  },
);

authRouter.post(
  "/reset-password",
  authRateLimiter,
  validate({ body: resetPasswordSchema }),
  async (req, res) => {
    await authService.resetPassword(req.body.token, req.body.newPassword);
    res.json({ success: true, data: { reset: true } });
  },
);

authRouter.post(
  "/change-password",
  authenticate,
  validate({ body: changePasswordSchema }),
  async (req, res) => {
    await authService.changePassword(req.user!.id, req.body.currentPassword, req.body.newPassword);
    res.json({ success: true, data: { changed: true } });
  },
);
