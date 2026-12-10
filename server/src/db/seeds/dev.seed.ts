import { eq } from "drizzle-orm";
import { db, pool } from "../index";
import {
  announcements,
  blogPosts,
  categories,
  platformSettings,
  profiles,
  skills,
  tags,
  tasks,
  taskTags,
  userRoles,
  users,
  userSkills,
  wallets,
} from "../schema";
import { hashPassword } from "../../lib/crypto";
import { logger } from "../../lib/logger";

export async function runSeed() {
  logger.info("Running Wink PostgreSQL dev seed...");

  // 1. Platform Settings
  await db
    .insert(platformSettings)
    .values([
      { key: "platform_fee_rate", value: 0.05 },
      { key: "escrow_auto_release_hours", value: 72 },
      { key: "supported_currencies", value: ["GHS", "USD"] },
      { key: "require_kyc_for_payout", value: false },
    ])
    .onConflictDoNothing();

  // 2. Categories (matching frontend TASK_CATEGORIES)
  const categoryData = [
    { slug: "errand", name: "Errands", defaultType: "physical" as const, sortOrder: 1 },
    { slug: "delivery", name: "Delivery", defaultType: "physical" as const, sortOrder: 2 },
    { slug: "cleaning", name: "Cleaning", defaultType: "physical" as const, sortOrder: 3 },
    { slug: "handyman", name: "Handyman", defaultType: "physical" as const, sortOrder: 4 },
    { slug: "tutor", name: "Tutoring", defaultType: "both" as const, sortOrder: 5 },
    { slug: "design", name: "Design", defaultType: "digital" as const, sortOrder: 6 },
    { slug: "writing", name: "Writing", defaultType: "digital" as const, sortOrder: 7 },
    { slug: "dev", name: "Development", defaultType: "digital" as const, sortOrder: 8 },
    { slug: "marketing", name: "Marketing", defaultType: "digital" as const, sortOrder: 9 },
    { slug: "other", name: "Other", defaultType: "both" as const, sortOrder: 10 },
  ];

  await db.insert(categories).values(categoryData).onConflictDoNothing();
  const allCats = await db.select().from(categories);
  const catBySlug = new Map(allCats.map((c) => [c.slug, c]));

  // 3. Skills
  const skillSeeds = [
    { categorySlug: "handyman", slug: "electrical-wiring", name: "Electrical Wiring & Inverters" },
    { categorySlug: "handyman", slug: "plumbing-repairs", name: "Plumbing & Pipe Fitting" },
    { categorySlug: "cleaning", slug: "deep-cleaning", name: "Post-Construction Deep Clean" },
    { categorySlug: "design", slug: "brand-identity", name: "Brand Identity & Logo Design" },
    { categorySlug: "dev", slug: "react-typescript", name: "React & TypeScript" },
    { categorySlug: "writing", slug: "technical-docs", name: "Technical Documentation" },
  ];

  for (const s of skillSeeds) {
    const cat = catBySlug.get(s.categorySlug);
    if (!cat) continue;
    await db
      .insert(skills)
      .values({ categoryId: cat.id, slug: s.slug, name: s.name })
      .onConflictDoNothing();
  }

  // 4. Users (Admin + Client + Skilled Worker)
  const passwordHash = await hashPassword("Password123!");

  const seedUsers = [
    {
      email: "admin@wink.app",
      username: "winkadmin",
      displayName: "Wink Admin",
      role: "admin" as const,
      mode: "both" as const,
      city: "Accra",
      locationLabel: "Osu, Accra",
      lat: 5.556,
      lng: -0.176,
    },
    {
      email: "ama@wink.app",
      username: "amaserwaa",
      displayName: "Ama Serwaa",
      role: "user" as const,
      mode: "client" as const,
      city: "Accra",
      locationLabel: "East Legon, Accra",
      lat: 5.635,
      lng: -0.157,
    },
    {
      email: "kwesi@wink.app",
      username: "kwesiboateng",
      displayName: "Kwesi Boateng",
      role: "user" as const,
      mode: "worker" as const,
      city: "Accra",
      locationLabel: "Airport Residential, Accra",
      lat: 5.605,
      lng: -0.176,
    },
  ];

  const seededIds: Record<string, string> = {};
  for (const u of seedUsers) {
    const [existing] = await db.select().from(users).where(eq(users.email, u.email));
    let userId = existing?.id;
    if (!userId) {
      const [inserted] = await db
        .insert(users)
        .values({ email: u.email, passwordHash, status: "active", emailVerifiedAt: new Date() })
        .returning({ id: users.id });
      userId = inserted!.id;

      await db.insert(profiles).values({
        userId,
        username: u.username,
        displayName: u.displayName,
        accountMode: u.mode,
        preferredCurrency: "GHS",
        city: u.city,
        countryCode: "GH",
        locationLabel: u.locationLabel,
        locationLat: u.lat,
        locationLng: u.lng,
        isVerified: true,
        verificationTier: "id_verified",
        averageRating: "4.90",
        reviewCount: 6,
      });

      await db.insert(userRoles).values({ userId, role: u.role }).onConflictDoNothing();
      await db
        .insert(wallets)
        .values([
          { userId, currency: "GHS" },
          { userId, currency: "USD" },
        ])
        .onConflictDoNothing();
    }
    seededIds[u.email] = userId;
  }

  // Attach skills to worker
  const kwesiId = seededIds["kwesi@wink.app"];
  const allSkills = await db.select().from(skills);
  if (kwesiId && allSkills.length > 0) {
    await db
      .insert(userSkills)
      .values(allSkills.slice(0, 3).map((sk, idx) => ({ userId: kwesiId, skillId: sk.id, yearsExperience: 4, isPrimary: idx === 0 })))
      .onConflictDoNothing();
  }

  // 5. Tasks + Tags
  const existingTasks = await db.select({ id: tasks.id }).from(tasks).limit(1);
  const amaId = seededIds["ama@wink.app"];
  if (existingTasks.length === 0 && amaId) {
    const taskSeeds = [
      {
        postedBy: amaId,
        categoryId: catBySlug.get("handyman")!.id,
        title: "Diagnose & wire inverter backup system for home office",
        description:
          "Need a qualified electrician to inspect existing distribution board, wire a 3.5kVA inverter system, and balance critical loads. All inverter equipment and batteries on site.",
        type: "physical" as const,
        price: "450.00",
        currency: "GHS" as const,
        priority: "urgent" as const,
        locationLabel: "East Legon",
        city: "Accra",
        countryCode: "GH",
        locationLat: 5.635,
        locationLng: -0.157,
      },
      {
        postedBy: amaId,
        categoryId: catBySlug.get("design")!.id,
        title: "Design brand identity kit & logo for artisanal roastery",
        description:
          "Looking for a seasoned visual designer to craft a distinct brand identity kit: vector primary and secondary logos, typographic hierarchy, color palette, and packaging labels.",
        type: "digital" as const,
        price: "850.00",
        currency: "GHS" as const,
        priority: "normal" as const,
      },
      {
        postedBy: amaId,
        categoryId: catBySlug.get("dev")!.id,
        title: "Build responsive React + Tailwind application dashboard",
        description:
          "Clean Figma designs ready. Need pixel-perfect React 18 + Tailwind components, accessible modals, and responsive layout for mobile and desktop screens.",
        type: "digital" as const,
        price: "150.00",
        currency: "USD" as const,
        priority: "normal" as const,
      },
    ];

    const insertedTasks = await db.insert(tasks).values(taskSeeds).returning({ id: tasks.id });

    await db
      .insert(tags)
      .values([
        { name: "Electrical", slug: "electrical", usageCount: 1 },
        { name: "Urgent", slug: "urgent", usageCount: 1 },
        { name: "Figma", slug: "figma", usageCount: 1 },
      ])
      .onConflictDoNothing();
    const allTags = await db.select().from(tags);
    if (insertedTasks[0] && allTags[0]) {
      await db.insert(taskTags).values({ taskId: insertedTasks[0].id, tagId: allTags[0].id }).onConflictDoNothing();
    }
  }

  // 6. Blog Posts & Announcements
  const adminId = seededIds["admin@wink.app"];
  await db
    .insert(blogPosts)
    .values([
      {
        slug: "how-to-post-tasks-that-get-accepted",
        title: "How to post tasks that get accepted in minutes",
        excerpt: "Learn how clear descriptions, fair pricing, and responsive communication help you find top taskers faster.",
        content:
          "When you need a job done quickly, how you write your task listing makes all the difference.\n\n### 1. Be clear and specific\nProvide exact deliverables, site conditions, and timelines.\n\n### 2. Escrow protects both sides\nWith Wink and Paystack, funds remain in escrow until you approve the completed task.",
        coverUrl: "https://images.unsplash.com/photo-1556740738-b6a63e27c4df?w=800",
        authorId: adminId,
        status: "published",
        publishedAt: new Date(),
      },
      {
        slug: "secure-escrow-with-paystack",
        title: "Safety & Escrow on Wink: How Paystack keeps your funds secure",
        excerpt: "Here is how our automated milestone escrow protects every transaction in GHS and USD.",
        content:
          "When a bid is accepted, payment is locked securely in escrow via Paystack. Once the task is completed and approved (or 72 hours after submission without dispute), net earnings are credited to the worker's wallet.",
        coverUrl: "https://images.unsplash.com/photo-1559526324-4b87b5e36e44?w=800",
        authorId: adminId,
        status: "published",
        publishedAt: new Date(),
      },
    ])
    .onConflictDoNothing();

  const existingAnn = await db.select({ id: announcements.id }).from(announcements).limit(1);
  if (existingAnn.length === 0 && adminId) {
    await db.insert(announcements).values({
      title: "Escrow Protection Active",
      message: "All tasks on Wink are protected by Paystack Escrow with 72-hour auto-release protection.",
      priority: "info",
      targetAudience: "all",
      createdBy: adminId,
    });
  }

  logger.info("Seed completed successfully");
}

if (import.meta.main) {
  runSeed()
    .then(() => pool.end())
    .catch((err) => {
      logger.error({ err }, "Seed failed");
      process.exit(1);
    });
}
