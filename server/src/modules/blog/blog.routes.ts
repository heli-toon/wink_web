import { and, desc, eq, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db } from "../../db";
import { blogPosts, waitlistEntries } from "../../db/schema";
import { NotFoundError } from "../../lib/errors";
import { getParam, validate } from "../../middleware/validate";

export const blogRouter = Router();
export const waitlistRouter = Router();

blogRouter.get("/", async (_req, res) => {
  const rows = await db
    .select({
      id: blogPosts.id,
      slug: blogPosts.slug,
      title: blogPosts.title,
      excerpt: blogPosts.excerpt,
      cover_url: blogPosts.coverUrl,
      reading_time_minutes: blogPosts.readingTimeMinutes,
      published_at: blogPosts.publishedAt,
    })
    .from(blogPosts)
    .where(eq(blogPosts.status, "published"))
    .orderBy(desc(blogPosts.publishedAt));

  res.json({ success: true, data: rows });
});

blogRouter.get("/:slug", async (req, res) => {
  const [post] = await db
    .select({
      id: blogPosts.id,
      slug: blogPosts.slug,
      title: blogPosts.title,
      excerpt: blogPosts.excerpt,
      content: blogPosts.content,
      cover_url: blogPosts.coverUrl,
      reading_time_minutes: blogPosts.readingTimeMinutes,
      published_at: blogPosts.publishedAt,
    })
    .from(blogPosts)
    .where(and(eq(blogPosts.slug, getParam(req, "slug")), eq(blogPosts.status, "published")))
    .limit(1);

  if (!post) throw new NotFoundError("Blog post not found");

  void db
    .update(blogPosts)
    .set({ viewCount: sql`${blogPosts.viewCount} + 1` })
    .where(eq(blogPosts.id, post.id));

  res.json({ success: true, data: post });
});

const waitlistSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  roleInterest: z.string().trim().max(60).optional(),
  city: z.string().trim().max(80).optional(),
  referralCode: z.string().trim().max(40).optional(),
});

waitlistRouter.post("/", validate({ body: waitlistSchema }), async (req, res) => {
  const body = req.body as z.infer<typeof waitlistSchema>;
  const [entry] = await db
    .insert(waitlistEntries)
    .values({
      email: body.email,
      roleInterest: body.roleInterest ?? null,
      city: body.city ?? null,
      referralCode: body.referralCode ?? null,
    })
    .onConflictDoNothing()
    .returning();

  res.status(201).json({ success: true, data: entry ?? { email: body.email, alreadyJoined: true } });
});
