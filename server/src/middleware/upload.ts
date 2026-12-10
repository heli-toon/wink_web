import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import multer from "multer";
import { ALLOWED_UPLOAD_MIME_TYPES } from "../config/constants";
import { env } from "../config/env";
import { BadRequestError } from "../lib/errors";
import { storageService } from "../lib/storage";

const ALLOWED_FOLDERS = new Set([
  "avatars",
  "tasks",
  "messages",
  "portfolio",
  "kyc",
  "disputes",
  "blog",
]);

const diskStorage = multer.diskStorage({
  destination(req, _file, cb) {
    const rawFolder = typeof req.body?.folder === "string" ? req.body.folder : "tasks";
    const folder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : "tasks";
    const dest = path.join(storageService.getRootDir(), folder);
    mkdirSync(dest, { recursive: true });
    (req as unknown as { uploadFolder: string }).uploadFolder = folder;
    cb(null, dest);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase().slice(0, 10);
    cb(null, `${randomUUID()}${ext}`);
  },
});

export const uploadMiddleware = multer({
  storage: diskStorage,
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
    files: 5,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_UPLOAD_MIME_TYPES.has(file.mimetype)) {
      cb(new BadRequestError(`Unsupported file type: ${file.mimetype}`, "UNSUPPORTED_FILE_TYPE"));
      return;
    }
    cb(null, true);
  },
});
