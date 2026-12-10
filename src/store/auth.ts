import { create } from "zustand";

export type AppRole = "admin" | "moderator" | "support" | "user";

export interface AuthUser {
  id: string;
  email: string;
  roles: AppRole[];
}

export interface UserProfile {
  userId: string;
  username: string;
  display_name?: string | null;
  displayName?: string | null;
  avatar_url?: string | null;
  avatarUrl?: string | null;
  average_rating?: string | number | null;
  averageRating?: string | number | null;
  preferredCurrency?: "GHS" | "USD";
}

interface AuthState {
  session: { accessToken: string } | null;
  user: AuthUser | null;
  profile: {
    id: string;
    display_name: string | null;
    username: string | null;
    avatar_url: string | null;
    average_rating?: number | null;
  } | null;
  isAdmin: boolean;
  loading: boolean;
  setSession: (s: { accessToken: string; user: AuthUser } | null) => void;
  setProfile: (p: AuthState["profile"]) => void;
  setIsAdmin: (b: boolean) => void;
  setLoading: (b: boolean) => void;
  reset: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  session: null,
  user: null,
  profile: null,
  isAdmin: false,
  loading: true,
  setSession: (payload) =>
    set({
      session: payload ? { accessToken: payload.accessToken } : null,
      user: payload?.user ?? null,
      isAdmin: Boolean(payload?.user?.roles?.includes("admin") || payload?.user?.roles?.includes("moderator")),
    }),
  setProfile: (profile) => set({ profile }),
  setIsAdmin: (isAdmin) => set({ isAdmin }),
  setLoading: (loading) => set({ loading }),
  reset: () => set({ session: null, user: null, profile: null, isAdmin: false }),
}));
