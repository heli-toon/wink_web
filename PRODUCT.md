# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Skilled Workers & Tradespeople (Primary Marketing Target)**: Technicians, handymen, mechanics, cleaners, delivery and errand runners, and artisans looking for reliable local work, fair pay, and a verified reputation.
- **Digital Freelancers**: Designers, developers, content creators, copywriters, and online specialists providing remote services.
- **Task Posters / Clients**: Individuals, households, and business owners needing physical jobs or digital projects executed quickly with verified accountability.

## Product Purpose

Wink connects people who need tasks done with trusted skilled workers and freelancers. It exists to reduce the friction, distrust, and uncertainty of hiring informal or freelance labor by providing direct task posting, clear pricing, verified profiles, in-app messaging, and escrow-backed payments.

## Positioning

A marketplace focused on skilled physical workers and service trades first, alongside digital freelancers. Unlike generic classifieds boards that offer no payment security or reputation tracking, Wink pairs location-aware task matching with escrow protection and verified identity. The product maintains a broad, modern brand presentation without being labeled or restricted to specific regional or "Pan-African" confines.

## Operating Context

- Mobile and desktop web browsers; heavily mobile-accessed in field settings by workers on-site.
- Real-time coordination and task negotiations happening via in-app chat.
- Escrow transactions held securely until completion sign-off.

## Capabilities and Constraints

- **Confirmed Functionality**:
  - Dual task categorization: Physical tasks (location, distance calculation) and Digital tasks (remote).
  - Task lifecycle management: Post, browse, filter, apply/bid, accept, track in-progress, and complete.
  - In-app direct messaging linked to task negotiations.
  - Paystack payment gateway integration with escrow holding via Supabase Edge Functions.
  - Verified user profiles, ratings, and feedback reviews.
  - Built-in interactive demo session with mock data for instant product preview without credentials.
  - Role-based moderation (`admin`, `moderator`, `user`) and blog management.
- **Technical Stack**:
  - React 18, Vite, TypeScript, Tailwind CSS, shadcn/ui (Radix primitives), Zustand, TanStack Query, Supabase (PostgreSQL, RLS, Auth, Edge Functions).
- **Undecided Product Facts**:
  - Long-term platform fee/commission structure on escrow releases.

## Brand Commitments

- **Name**: Wink
- **Tagline**: "Tasks, done in a wink."
- **Tone & Voice**: Direct, energetic, approachable, modern, and trustworthy.
- **Assets**: Core logo asset at `/logo.svg`.

## Evidence on Hand

- Functional web application codebase with full page routes (`src/pages/*`).
- Database migration files and RLS schema definitions (`supabase/migrations/`).
- Edge functions handling payment initialization and verification (`supabase/paystack-*`).
- Mock dataset covering realistic tasks, profiles, and reviews (`src/lib/mockData.ts`).
- Absence: No fabricated customer quotes, case studies, or unverified claims.

## Product Principles

1. **Skilled Workers at the Center**: Design every primary workflow with the speed, clarity, and mobile reality of on-the-ground trades and service workers in mind.
2. **Trust by Default**: Eliminate mutual distrust between poster and worker through profile verification, transparent ratings, and upfront escrow holding.
3. **Immediacy Over Overhead**: Enable users to post, discover, bid, and communicate with minimal friction and no unnecessary administrative hoops.
4. **Accessible Exploration**: Allow users to experience and evaluate the marketplace immediately through open browsing and built-in demo access.

## Accessibility & Inclusion

- Responsive, mobile-first layouts with touch-friendly targets suitable for workers navigating the app on mobile devices.
- High-contrast, legible typography, clear status indicators, and keyboard-navigable dialogs and menus using accessible Radix UI primitives.
