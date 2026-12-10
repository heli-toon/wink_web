import { Router } from "express";
import { BadRequestError } from "../../lib/errors";
import { storageService } from "../../lib/storage";
import { authenticate } from "../../middleware/authenticate";
import { uploadRateLimiter } from "../../middleware/rateLimit";
import { uploadMiddleware } from "../../middleware/upload";

export const uploadsRouter = Router();

uploadsRouter.post(
  "/",
  authenticate,
  uploadRateLimiter,
  uploadMiddleware.array("files", 5),
  (req, res) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      throw new BadRequestError("No files uploaded", "NO_FILES");
    }

    const folder = (req as unknown as { uploadFolder?: string }).uploadFolder ?? "tasks";
    const uploaded = files.map((f) => {
      const storageKey = `${folder}/${f.filename}`;
      return {
        storageKey,
        url: storageService.buildPublicUrl(storageKey),
        fileName: f.originalname,
        mimeType: f.mimetype,
        sizeBytes: f.size,
      };
    });

    res.status(201).json({ success: true, data: uploaded });
  },
);
