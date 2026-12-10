import { mkdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { env } from "../config/env";
import { logger } from "./logger";

export interface StoredFile {
  storageKey: string;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface StorageService {
  buildPublicUrl(storageKey: string): string;
  delete(storageKey: string): Promise<void>;
}

/**
 * Local disk storage adapter serving files from Express /uploads.
 * Swap this implementation for S3/R2 later without changing module APIs.
 */
class LocalDiskStorageService implements StorageService {
  private readonly rootDir: string;

  constructor(uploadDir: string) {
    this.rootDir = path.resolve(uploadDir);
    mkdirSync(this.rootDir, { recursive: true });
    for (const sub of ["avatars", "tasks", "messages", "portfolio", "kyc", "disputes", "blog"]) {
      mkdirSync(path.join(this.rootDir, sub), { recursive: true });
    }
  }

  getRootDir(): string {
    return this.rootDir;
  }

  buildPublicUrl(storageKey: string): string {
    const cleanKey = storageKey.replace(/^\/+/, "");
    return `/uploads/${cleanKey}`;
  }

  async delete(storageKey: string): Promise<void> {
    const cleanKey = storageKey.replace(/^\/+/, "");
    const target = path.resolve(this.rootDir, cleanKey);
    if (!target.startsWith(this.rootDir)) {
      logger.warn({ storageKey }, "Blocked path traversal attempt in storage delete");
      return;
    }
    try {
      unlinkSync(target);
    } catch (err) {
      logger.warn({ err, storageKey }, "Failed to delete local uploaded file");
    }
  }
}

export const storageService = new LocalDiskStorageService(env.UPLOAD_DIR);
