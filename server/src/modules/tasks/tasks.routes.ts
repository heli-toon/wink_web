import { Router } from "express";
import { z } from "zod";
import { authenticate, optionalAuthenticate } from "../../middleware/authenticate";
import { getParam, getValidatedQuery, validate } from "../../middleware/validate";
import {
  cancelTaskSchema,
  createProposalSchema,
  createTaskSchema,
  decideProposalSchema,
  listTasksQuerySchema,
  updateTaskSchema,
} from "./tasks.schemas";
import * as tasksService from "./tasks.service";

export const tasksRouter = Router();
export const requestsRouter = Router();
export const taxonomyRouter = Router();

const uuidParam = z.object({ id: z.string().uuid() });

taxonomyRouter.get("/categories", async (_req, res) => {
  const data = await tasksService.listCategories();
  res.json({ success: true, data });
});

taxonomyRouter.get("/tags", async (_req, res) => {
  const data = await tasksService.listTags();
  res.json({ success: true, data });
});

tasksRouter.get("/", validate({ query: listTasksQuerySchema }), async (req, res) => {
  const query = getValidatedQuery<z.infer<typeof listTasksQuerySchema>>(req);
  const data = await tasksService.listTasks(query);
  res.json({ success: true, data });
});

tasksRouter.get("/mine", authenticate, async (req, res) => {
  const data = await tasksService.getMyTasks(req.user!.id);
  res.json({ success: true, data });
});

tasksRouter.post("/", authenticate, validate({ body: createTaskSchema }), async (req, res) => {
  const data = await tasksService.createTask(req.user!.id, req.body);
  res.status(201).json({ success: true, data });
});

tasksRouter.get("/:id", optionalAuthenticate, validate({ params: uuidParam }), async (req, res) => {
  const data = await tasksService.getTaskById(getParam(req), req.user?.id, req.user?.roles);
  res.json({ success: true, data });
});

tasksRouter.patch(
  "/:id",
  authenticate,
  validate({ params: uuidParam, body: updateTaskSchema }),
  async (req, res) => {
    const isAdmin = req.user!.roles.includes("admin");
    const data = await tasksService.updateTask(getParam(req), req.user!.id, isAdmin, req.body);
    res.json({ success: true, data });
  },
);

tasksRouter.delete("/:id", authenticate, validate({ params: uuidParam }), async (req, res) => {
  const isAdmin = req.user!.roles.includes("admin");
  await tasksService.deleteTask(getParam(req), req.user!.id, isAdmin);
  res.json({ success: true, data: { deleted: true } });
});

tasksRouter.post("/:id/bookmark", authenticate, validate({ params: uuidParam }), async (req, res) => {
  const data = await tasksService.toggleBookmark(req.user!.id, getParam(req), true);
  res.json({ success: true, data });
});

tasksRouter.delete("/:id/bookmark", authenticate, validate({ params: uuidParam }), async (req, res) => {
  const data = await tasksService.toggleBookmark(req.user!.id, getParam(req), false);
  res.json({ success: true, data });
});

tasksRouter.post(
  "/:id/requests",
  authenticate,
  validate({ params: uuidParam, body: createProposalSchema }),
  async (req, res) => {
    const data = await tasksService.createProposal(getParam(req), req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  },
);

tasksRouter.post("/:id/submit", authenticate, validate({ params: uuidParam }), async (req, res) => {
  const data = await tasksService.submitWorkForReview(getParam(req), req.user!.id);
  res.json({ success: true, data });
});

tasksRouter.post(
  "/:id/cancel",
  authenticate,
  validate({ params: uuidParam, body: cancelTaskSchema }),
  async (req, res) => {
    const isAdmin = req.user!.roles.includes("admin");
    const data = await tasksService.cancelTask(getParam(req), req.user!.id, isAdmin, req.body.reason);
    res.json({ success: true, data });
  },
);

requestsRouter.patch(
  "/:id/decide",
  authenticate,
  validate({ params: uuidParam, body: decideProposalSchema }),
  async (req, res) => {
    const data = await tasksService.decideProposal(getParam(req), req.user!.id, req.body.decision);
    res.json({ success: true, data });
  },
);
