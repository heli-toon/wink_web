# WINK ⚡

**WINK** is a modern, peer-to-peer task marketplace web application that connects people who need tasks done with trusted individuals who can do them — whether locally in person or remotely worldwide.

---

## 🌟 Overview

WINK simplifies task outsourcing and gig work by offering a streamlined platform where users can post jobs, set custom budgets, receive offers, communicate in real time, and complete payments safely.

- **Dual Task Modes**:
  - **Physical Tasks**: Local errands, deliveries, handyman repairs, cleaning, etc. (with location tracking and distance calculation).
  - **Digital Tasks**: Remote design, writing, software development, tutoring, marketing, and online assistance.
- **Escrow Payments**: Integrated with **Paystack** to hold funds securely until tasks are completed and approved.
- **Trust & Reputation**: Verified user profiles, star ratings, and community reviews.
- **Built-in Demo Mode**: Interactive offline preview mode with mock data, enabling immediate testing and exploration without requiring backend configuration.
- **Direct Messaging**: In-app chat connecting task posters with applicants to coordinate details.
- **Administration & Moderation**: Role-based access control (`admin`, `moderator`, `user`) with an admin overview and blog management.

---

## 🛠️ Tech Stack

- **Framework & Build**: [React 18](https://react.dev/) + [Vite](https://vitejs.dev/) + [TypeScript](https://www.typescriptlang.org/)
- **UI & Styling**: [Tailwind CSS](https://tailwindcss.com/) + [shadcn/ui](https://ui.shadcn.com/) (Radix UI primitives)
- **Icons**: [Lucide React](https://lucide.dev/)
- **State Management & Data Fetching**: [Zustand](https://zustand-demo.pmnd.rs/) + [TanStack Query (React Query)](https://tanstack.com/query)
- **Routing**: [React Router DOM v6](https://reactrouter.com/)
- **Backend & Database**: [Supabase](https://supabase.com/) (PostgreSQL with RLS, Auth, Database Functions, and Edge Functions)
- **Payments**: Paystack (via Supabase Edge Functions)
- **Testing**: [Vitest](https://vitest.dev/) + Testing Library

---

## 📂 Project Structure

```
wink_web/
├── public/                 # Static assets and brand logos
├── src/
│   ├── assets/             # Project visual assets
│   ├── components/
│   │   ├── layout/         # App layout, header, and navigation
│   │   ├── ui/             # Radix + Tailwind reusable UI components (shadcn/ui)
│   │   └── wink/           # Domain-specific components (TaskCard, EmptyState, PageHeader)
│   ├── hooks/              # Custom React hooks (toast, mobile detection, etc.)
│   ├── integrations/
│   │   └── supabase/       # Supabase client initialization and database types
│   ├── lib/                # Utilities, formatting helpers, and mock demo data
│   ├── pages/              # Application pages and route views
│   │   ├── admin/          # Admin dashboard and moderation
│   │   ├── auth/           # Sign-in and sign-up flows
│   │   ├── blog/           # Platform blog and articles
│   │   ├── chat/           # In-app real-time messaging
│   │   ├── profile/        # User profile, history, and reviews
│   │   └── tasks/          # Task browsing, creation, and task detail views
│   ├── store/              # Zustand stores (authentication, search/filters)
│   ├── App.tsx             # Root application routes and providers
│   └── main.tsx            # Application entry point
├── supabase/
│   ├── migrations/         # PostgreSQL schema migrations and RLS policies
│   ├── paystack-initialize/# Edge function: initiate payment transaction
│   ├── paystack-verify/    # Edge function: verify transaction status
│   └── paystack-webhook/   # Edge function: handle Paystack payment webhooks
└── package.json
```

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18+) or [Bun](https://bun.sh/)

### 1. Installation

Install dependencies using Bun or npm:

```bash
bun install
# or
npm install
```

### 2. Environment Variables

Create a `.env` file in the project root based on `.env.example`:

```bash
cp .env.example .env
```

Set your Supabase configuration:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-anon-key
```

> **Note:** If you launch without Supabase credentials, click **"Demo Mode"** on the landing page or sign-in page to test the app using offline mock data.

### 3. Development Server

Start the local development server:

```bash
bun dev
# or
npm run dev
```

Visit [http://localhost:5173](http://localhost:5173) in your browser.

### 4. Build & Testing

```bash
# Run unit tests
bun run test

# Run code linter
bun run lint

# Build for production
bun run build
```

---

## 🔒 Security & Database Architecture

- **Row Level Security (RLS)**: Enforced across all Supabase database tables (`profiles`, `tasks`, `task_requests`, `conversations`, `messages`, `reviews`, `transactions`).
- **Separation of Privileges**: User roles (`admin`, `moderator`, `user`) are stored in an isolated `user_roles` table with strictly controlled access policies.
