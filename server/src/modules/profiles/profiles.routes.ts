import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate";
import { getParam, getValidatedQuery, validate } from "../../middleware/validate";
import {
  createPortfolioSchema,
  setSkillsSchema,
  submitKycSchema,
  updateProfileSchema,
  workerSearchQuerySchema,
} from "./profiles.schemas";
import * as profilesService from "./profiles.service";

export const profilesRouter = Router();

const uuidParam = z.object({ id: z.string().uuid() });

profilesRouter.get("/skills", async (_req, res) => {
  const data = await profilesService.listSkillsCatalog();
  res.json({ success: true, data });
});

profilesRouter.get(
  "/workers",
  validate({ query: workerSearchQuerySchema }),
  async (req, res) => {
    const query = getValidatedQuery<z.infer<typeof workerSearchQuerySchema>>(req);
    const data = await profilesService.searchWorkers(query);
    res.json({ success: true, data });
  },
);

profilesRouter.get("/me", authenticate, async (req, res) => {
  const data = await profilesService.getProfileByIdOrUsername(req.user!.id);
  res.json({ success: true, data });
});

profilesRouter.patch("/me", authenticate, validate({ body: updateProfileSchema }), async (req, res) => {
  const data = await profilesService.updateMyProfile(req.user!.id, req.body);
  res.json({ success: true, data });
});

profilesRouter.put("/me/skills", authenticate, validate({ body: setSkillsSchema }), async (req, res) => {
  const data = await profilesService.setMySkills(req.user!.id, req.body.skills);
  res.json({ success: true, data });
});

profilesRouter.post(
  "/me/portfolio",
  authenticate,
  validate({ body: createPortfolioSchema }),
  async (req, res) => {
    const data = await profilesService.addPortfolioItem(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  },
);

profilesRouter.delete(
  "/me/portfolio/:id",
  authenticate,
  validate({ params: uuidParam }),
  async (req, res) => {
    await profilesService.deletePortfolioItem(req.user!.id, getParam(req));
    res.json({ success: true, data: { deleted: true } });
  },
);

profilesRouter.get("/me/kyc", authenticate, async (req, res) => {
  const data = await profilesService.getMyKycStatus(req.user!.id);
  res.json({ success: true, data });
});

profilesRouter.post("/me/kyc", authenticate, validate({ body: submitKycSchema }), async (req, res) => {
  const data = await profilesService.submitKyc(req.user!.id, req.body);
  res.status(201).json({ success: true, data });
});

profilesRouter.get("/me/saved-workers", authenticate, async (req, res) => {
  const data = await profilesService.listSavedWorkers(req.user!.id);
  res.json({ success: true, data });
});

profilesRouter.post(
  "/:id/save",
  authenticate,
  validate({ params: uuidParam }),
  async (req, res) => {
    const data = await profilesService.toggleSavedWorker(req.user!.id, getParam(req), true);
    res.json({ success: true, data });
  },
);

profilesRouter.delete(
  "/:id/save",
  authenticate,
  validate({ params: uuidParam }),
  async (req, res) => {
    const data = await profilesService.toggleSavedWorker(req.user!.id, getParam(req), false);
    res.json({ success: true, data });
  },
);

profilesRouter.get("/:idOrUsername", async (req, res) => {
  const data = await profilesService.getProfileByIdOrUsername(getParam(req, "idOrUsername"));
  res.json({ success: true, data });
});
