import type { TaskCardData } from "@/components/wink/TaskCard";

export const DEMO_USER = {
  id: "demo-user-1",
  aud: "authenticated",
  role: "authenticated",
  email: "demo@wink.app",
  app_metadata: {},
  user_metadata: { full_name: "Kofi Mensah", avatar_url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150" },
  created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
  updated_at: new Date().toISOString(),
} as any;

export const DEMO_PROFILE = {
  id: "demo-user-1",
  display_name: "Kofi Mensah",
  username: "kofimensah",
  avatar_url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
  bio: "Entrepreneur & project lead in Accra. Frequently posting errands and digital tech gigs.",
  location_label: "Osu, Accra",
  average_rating: 4.9,
  review_count: 14,
};

export const MOCK_TASKS: TaskCardData[] = [
  {
    id: "task-1",
    title: "Diagnose & wire inverter backup system for home office",
    description: "Need a qualified electrician to inspect existing distribution board, wire a 3.5kVA inverter system, and balance critical loads. All inverter equipment and batteries on site.",
    price: 450,
    currency: "GHS",
    type: "physical",
    category: "handyman",
    location_label: "East Legon",
    status: "open",
    created_at: new Date(Date.now() - 1000 * 60 * 25).toISOString(),
    poster: {
      display_name: "Ama Serwaa",
      avatar_url: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150",
      average_rating: 4.9,
    },
  },
  {
    id: "task-2",
    title: "Design brand identity kit & logo for artisanal roastery",
    description: "Looking for a seasoned visual designer to craft a distinct brand identity kit: vector primary and secondary logos, typographic hierarchy, color palette, and packaging labels.",
    price: 850,
    currency: "GHS",
    type: "digital",
    category: "design",
    location_label: null,
    status: "open",
    created_at: new Date(Date.now() - 1000 * 60 * 65).toISOString(),
    poster: {
      display_name: "Kwesi Boateng",
      avatar_url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
      average_rating: 5.0,
    },
  },
  {
    id: "task-3",
    title: "Emergency plumbing repair: kitchen drain pipe & pressure valve",
    description: "Under-sink drainage joint ruptured and main valve needs replacement. Need an experienced plumber with pipe wrench, Teflon tape, and PVC fittings.",
    price: 220,
    currency: "GHS",
    type: "physical",
    category: "handyman",
    location_label: "Airport Residential",
    status: "open",
    created_at: new Date(Date.now() - 1000 * 60 * 110).toISOString(),
    poster: {
      display_name: "Nana Yaa",
      avatar_url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
      average_rating: 4.8,
    },
  },
  {
    id: "task-4",
    title: "Build responsive React + Tailwind application dashboard",
    description: "Clean Figma designs ready. Need pixel-perfect React 18 + Tailwind components, accessible modals, and responsive layout for mobile and desktop screens.",
    price: 1600,
    currency: "GHS",
    type: "digital",
    category: "dev",
    location_label: null,
    status: "open",
    created_at: new Date(Date.now() - 1000 * 60 * 190).toISOString(),
    poster: {
      display_name: "David Adeleke",
      avatar_url: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150",
      average_rating: 4.9,
    },
  },
  {
    id: "task-5",
    title: "Post-construction deep clean for 3-bedroom apartment",
    description: "Thorough dusting, window scraping, paint residue removal, and tile floor buffing following renovation. Bring commercial cleaning kit and industrial vacuum.",
    price: 550,
    currency: "GHS",
    type: "physical",
    category: "cleaning",
    location_label: "Cantonments",
    status: "open",
    created_at: new Date(Date.now() - 1000 * 60 * 320).toISOString(),
    poster: {
      display_name: "Kojo Antwi",
      avatar_url: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150",
      average_rating: 4.7,
    },
  },
  {
    id: "task-6",
    title: "Technical documentation & API guide for fintech integration",
    description: "Document REST endpoints, authentication flows, error handling codes, and SDK setup snippets for external developer onboarding.",
    price: 900,
    currency: "GHS",
    type: "digital",
    category: "writing",
    location_label: null,
    status: "open",
    created_at: new Date(Date.now() - 1000 * 60 * 480).toISOString(),
    poster: {
      display_name: "Abena Mensah",
      avatar_url: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150",
      average_rating: 5.0,
    },
  },
];

export const MOCK_BLOG_POSTS = [
  {
    id: "post-1",
    slug: "how-to-post-tasks-that-get-accepted",
    title: "How to post tasks that get accepted in minutes",
    excerpt: "Learn how clear descriptions, fair pricing, and responsive communication help you find top taskers faster.",
    content: `When you need a job done quickly, how you write your task listing makes all the difference.\n\n### 1. Be clear and specific\nInstead of posting "Help with some shopping", provide exact details: "Pick up 5 items from Koala Supermarket in Airport and deliver to Roman Ridge." Details remove uncertainty and attract experienced taskers.\n\n### 2. Price fairly\nReview similar listings on Wink to set competitive compensation. Factoring in travel time and complexity ensures high-quality applications within minutes.\n\n### 3. Escrow protects both sides\nWith Wink and Paystack, funds remain in escrow until you approve the completed task. You never have to worry about paying upfront without results.`,
    cover_url: "https://images.unsplash.com/photo-1556740738-b6a63e27c4df?w=800",
    published_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
  },
  {
    id: "post-2",
    slug: "physical-vs-digital-tasks",
    title: "Physical vs. Digital tasks: finding work that fits your schedule",
    excerpt: "Whether you prefer hands-on local errands or remote creative gigs, Wink is built for both.",
    content: `Wink was designed from the ground up as a hybrid marketplace.\n\nWhether you're a student running errands between classes, an artisan with carpentry tools, or a remote designer building brand identities from your laptop, Wink connects you with real opportunities across Ghana and beyond.\n\nFilter tasks by 'Local' or 'Remote' anytime in the Browse tab to discover new listings right now.`,
    cover_url: "https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=800",
    published_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7).toISOString(),
  },
  {
    id: "post-3",
    slug: "secure-escrow-with-paystack",
    title: "Safety & Escrow on Wink: How Paystack keeps your funds secure",
    excerpt: "Your security is our top priority. Here is how our automated milestone escrow protects every transaction.",
    content: `Nobody likes payment disputes. That's why Wink integrates directly with Paystack to safeguard funds during every stage of a task.\n\nWhen a task request is accepted, payment is authorized and held securely in escrow. The tasker completes the work with peace of mind knowing the funds are guaranteed. Once the task poster inspects and approves the job, payout is released immediately.\n\nFast, transparent, and hassle-free.`,
    cover_url: "https://images.unsplash.com/photo-1559526324-4b87b5e36e44?w=800",
    published_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 12).toISOString(),
  },
];

export const MOCK_REVIEWS = [
  {
    id: "rev-1",
    rating: 5,
    comment: "Prompt, courteous, and handled the delivery perfectly. Highly recommended!",
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
    reviewer_id: "u-2",
    reviewer: { display_name: "Ama Serwaa", avatar_url: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150" },
  },
  {
    id: "rev-2",
    rating: 5,
    comment: "Delivered the logo designs well ahead of deadline. Excellent creative instincts.",
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(),
    reviewer_id: "u-3",
    reviewer: { display_name: "Kwesi Boateng", avatar_url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150" },
  },
  {
    id: "rev-3",
    rating: 4.8,
    comment: "Great communication throughout the errand. Would gladly work with again.",
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 10).toISOString(),
    reviewer_id: "u-4",
    reviewer: { display_name: "Nana Yaa", avatar_url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150" },
  },
];

export const MOCK_CONVERSATIONS = [
  {
    id: "conv-1",
    task_id: "task-1",
    poster_id: "demo-user-1",
    worker_id: "u-2",
    last_message_at: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
    task: { title: "Diagnose & wire inverter backup system for home office" },
    other: {
      id: "u-2",
      display_name: "Ama Serwaa",
      avatar_url: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150",
    },
  },
  {
    id: "conv-2",
    task_id: "task-2",
    poster_id: "u-3",
    worker_id: "demo-user-1",
    last_message_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    task: { title: "Design brand identity kit & logo for artisanal roastery" },
    other: {
      id: "u-3",
      display_name: "Kwesi Boateng",
      avatar_url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
    },
  },
];

export const MOCK_MESSAGES: Record<string, Array<{ id: string; conversation_id: string; sender_id: string; body: string; created_at: string }>> = {
  "conv-1": [
    {
      id: "m-1",
      conversation_id: "conv-1",
      sender_id: "u-2",
      body: "Hi Kofi! I am at Champion Cleaners now. What was the order ticket number?",
      created_at: new Date(Date.now() - 1000 * 60 * 25).toISOString(),
    },
    {
      id: "m-2",
      conversation_id: "conv-1",
      sender_id: "demo-user-1",
      body: "Hey Ama! Ticket number is #CC-4892 under the name Kofi.",
      created_at: new Date(Date.now() - 1000 * 60 * 20).toISOString(),
    },
    {
      id: "m-3",
      conversation_id: "conv-1",
      sender_id: "u-2",
      body: "Got them! Heading over to the DHL office now.",
      created_at: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
    },
  ],
  "conv-2": [
    {
      id: "m-4",
      conversation_id: "conv-2",
      sender_id: "u-3",
      body: "Hello! We loved your portfolio. Are you ready to start on the brand guide?",
      created_at: new Date(Date.now() - 1000 * 60 * 130).toISOString(),
    },
    {
      id: "m-5",
      conversation_id: "conv-2",
      sender_id: "demo-user-1",
      body: "Yes! Reviewing the brief now. Will have the first 3 logo concepts by tomorrow afternoon.",
      created_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    },
  ],
};
