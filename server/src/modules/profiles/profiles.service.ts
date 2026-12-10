import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db, withTransaction } from "../../db";
import {
  categories,
  kycVerifications,
  portfolioItems,
  profiles,
  reviews,
  savedWorkers,
  skills,
  userSkills,
} from "../../db/schema";
import { sha256 } from "../../lib/crypto";
import { ConflictError, NotFoundError } from "../../lib/errors";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getProfileByIdOrUsername(idOrUsername: string) {
  const condition = UUID_REGEX.test(idOrUsername)
    ? eq(profiles.userId, idOrUsername)
    : eq(profiles.username, idOrUsername.toLowerCase());

  const [profile] = await db.select().from(profiles).where(condition).limit(1);
  if (!profile) throw new NotFoundError("Profile not found", "PROFILE_NOT_FOUND");

  const [workerSkills, portfolio, recentReviews] = await Promise.all([
    db
      .select({
        skillId: skills.id,
        slug: skills.slug,
        name: skills.name,
        yearsExperience: userSkills.yearsExperience,
        isPrimary: userSkills.isPrimary,
      })
      .from(userSkills)
      .innerJoin(skills, eq(userSkills.skillId, skills.id))
      .where(eq(userSkills.userId, profile.userId)),
    db
      .select()
      .from(portfolioItems)
      .where(eq(portfolioItems.userId, profile.userId))
      .orderBy(desc(portfolioItems.createdAt))
      .limit(20),
    db
      .select({
        id: reviews.id,
        taskId: reviews.taskId,
        rating: reviews.rating,
        communicationRating: reviews.communicationRating,
        qualityRating: reviews.qualityRating,
        punctualityRating: reviews.punctualityRating,
        comment: reviews.comment,
        responseComment: reviews.responseComment,
        createdAt: reviews.createdAt,
        reviewerId: reviews.reviewerId,
        reviewerName: profiles.displayName,
        reviewerUsername: profiles.username,
        reviewerAvatar: profiles.avatarUrl,
      })
      .from(reviews)
      .leftJoin(profiles, eq(reviews.reviewerId, profiles.userId))
      .where(and(eq(reviews.revieweeId, profile.userId), eq(reviews.isPublic, true)))
      .orderBy(desc(reviews.createdAt))
      .limit(20),
  ]);

  return {
    ...profile,
    skills: workerSkills,
    portfolio,
    reviews: recentReviews,
  };
}

export async function updateMyProfile(userId: string, data: Record<string, unknown>) {
  if (typeof data.username === "string") {
    const clean = data.username.toLowerCase();
    const [existing] = await db
      .select({ userId: profiles.userId })
      .from(profiles)
      .where(eq(profiles.username, clean))
      .limit(1);
    if (existing && existing.userId !== userId) {
      throw new ConflictError("Username is already taken", "USERNAME_TAKEN");
    }
    data.username = clean;
  }

  if (data.serviceRadiusKm !== undefined) data.serviceRadiusKm = String(data.serviceRadiusKm);
  if (data.hourlyRate !== undefined && data.hourlyRate !== null) data.hourlyRate = String(data.hourlyRate);

  const [updated] = await db
    .update(profiles)
    .set(data)
    .where(eq(profiles.userId, userId))
    .returning();

  if (!updated) throw new NotFoundError("Profile not found");
  return updated;
}

export async function setMySkills(
  userId: string,
  items: Array<{ skillId: string; yearsExperience: number; isPrimary: boolean }>,
) {
  return withTransaction(async (tx) => {
    await tx.delete(userSkills).where(eq(userSkills.userId, userId));
    if (items.length > 0) {
      await tx.insert(userSkills).values(
        items.map((item) => ({
          userId,
          skillId: item.skillId,
          yearsExperience: item.yearsExperience,
          isPrimary: item.isPrimary,
        })),
      );
    }
    return tx
      .select({
        skillId: skills.id,
        slug: skills.slug,
        name: skills.name,
        yearsExperience: userSkills.yearsExperience,
        isPrimary: userSkills.isPrimary,
      })
      .from(userSkills)
      .innerJoin(skills, eq(userSkills.skillId, skills.id))
      .where(eq(userSkills.userId, userId));
  });
}

export async function addPortfolioItem(
  userId: string,
  input: {
    categoryId?: string;
    title: string;
    description?: string;
    mediaUrls: string[];
    externalUrl?: string;
  },
) {
  const [item] = await db
    .insert(portfolioItems)
    .values({
      userId,
      categoryId: input.categoryId ?? null,
      title: input.title,
      description: input.description ?? null,
      mediaUrls: input.mediaUrls,
      externalUrl: input.externalUrl ?? null,
    })
    .returning();
  return item!;
}

export async function deletePortfolioItem(userId: string, itemId: string) {
  const deleted = await db
    .delete(portfolioItems)
    .where(and(eq(portfolioItems.id, itemId), eq(portfolioItems.userId, userId)))
    .returning({ id: portfolioItems.id });
  if (deleted.length === 0) throw new NotFoundError("Portfolio item not found");
}

export async function submitKyc(
  userId: string,
  input: {
    documentType: "ghana_card" | "passport" | "drivers_license" | "trade_cert";
    documentNumber: string;
    frontImageUrl: string;
    backImageUrl?: string;
    selfieUrl: string;
  },
) {
  const [record] = await db
    .insert(kycVerifications)
    .values({
      userId,
      documentType: input.documentType,
      documentNumberHash: sha256(input.documentNumber.trim().toUpperCase()),
      documentLast4: input.documentNumber.trim().slice(-4),
      frontImageUrl: input.frontImageUrl,
      backImageUrl: input.backImageUrl ?? null,
      selfieUrl: input.selfieUrl,
      status: "pending",
    })
    .returning();
  return record!;
}

export async function getMyKycStatus(userId: string) {
  return db
    .select()
    .from(kycVerifications)
    .where(eq(kycVerifications.userId, userId))
    .orderBy(desc(kycVerifications.submittedAt))
    .limit(5);
}

export async function toggleSavedWorker(userId: string, workerId: string, save: boolean) {
  if (save) {
    await db.insert(savedWorkers).values({ userId, workerId }).onConflictDoNothing();
  } else {
    await db
      .delete(savedWorkers)
      .where(and(eq(savedWorkers.userId, userId), eq(savedWorkers.workerId, workerId)));
  }
  return { saved: save };
}

export async function listSavedWorkers(userId: string) {
  return db
    .select({
      workerId: profiles.userId,
      username: profiles.username,
      displayName: profiles.displayName,
      avatarUrl: profiles.avatarUrl,
      headline: profiles.headline,
      averageRating: profiles.averageRating,
      reviewCount: profiles.reviewCount,
      isVerified: profiles.isVerified,
      locationLabel: profiles.locationLabel,
      savedAt: savedWorkers.createdAt,
    })
    .from(savedWorkers)
    .innerJoin(profiles, eq(savedWorkers.workerId, profiles.userId))
    .where(eq(savedWorkers.userId, userId))
    .orderBy(desc(savedWorkers.createdAt));
}

export async function searchWorkers(query: {
  q?: string;
  skillId?: string;
  categoryId?: string;
  lat?: number;
  lng?: number;
  radiusKm: number;
  verifiedOnly?: boolean;
  page: number;
  limit: number;
}) {
  const filters = [or(eq(profiles.accountMode, "worker"), eq(profiles.accountMode, "both"))];

  if (query.verifiedOnly) {
    filters.push(eq(profiles.isVerified, true));
  }

  if (query.q) {
    const pattern = `%${query.q}%`;
    filters.push(or(ilike(profiles.displayName, pattern), ilike(profiles.headline, pattern), ilike(profiles.bio, pattern)));
  }

  if (query.skillId) {
    const rows = await db
      .select({ userId: userSkills.userId })
      .from(userSkills)
      .where(eq(userSkills.skillId, query.skillId));
    const ids = rows.map((r) => r.userId);
    if (ids.length === 0) return { items: [], page: query.page, limit: query.limit };
    filters.push(inArray(profiles.userId, ids));
  } else if (query.categoryId) {
    const rows = await db
      .select({ userId: userSkills.userId })
      .from(userSkills)
      .innerJoin(skills, eq(userSkills.skillId, skills.id))
      .where(eq(skills.categoryId, query.categoryId));
    const ids = rows.map((r) => r.userId);
    if (ids.length === 0) return { items: [], page: query.page, limit: query.limit };
    filters.push(inArray(profiles.userId, ids));
  }

  if (query.lat !== undefined && query.lng !== undefined) {
    const radiusMeters = query.radiusKm * 1000;
    filters.push(
      sql`${profiles.locationLat} IS NOT NULL AND ${profiles.locationLng} IS NOT NULL AND earth_distance(ll_to_earth(${profiles.locationLat}, ${profiles.locationLng}), ll_to_earth(${query.lat}, ${query.lng})) <= ${radiusMeters}`,
    );
  }

  const offset = (query.page - 1) * query.limit;
  const items = await db
    .select()
    .from(profiles)
    .where(and(...filters))
    .orderBy(desc(profiles.averageRating), desc(profiles.tasksCompletedCount))
    .limit(query.limit)
    .offset(offset);

  return { items, page: query.page, limit: query.limit };
}

export async function listSkillsCatalog() {
  return db
    .select({
      id: skills.id,
      slug: skills.slug,
      name: skills.name,
      categoryId: skills.categoryId,
      categorySlug: categories.slug,
      categoryName: categories.name,
    })
    .from(skills)
    .innerJoin(categories, eq(skills.categoryId, categories.id))
    .where(eq(skills.isActive, true));
}
