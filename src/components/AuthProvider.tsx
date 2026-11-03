import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/store/auth";
import { DEMO_USER, DEMO_PROFILE } from "@/lib/mockData";

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const { setSession, setProfile, setIsAdmin, setLoading, reset } = useAuth();

  useEffect(() => {
    // 1) Check if demo session is active
    const demoActive = localStorage.getItem("wink_demo_session") === "true";
    if (demoActive) {
      setSession({
        user: DEMO_USER,
        access_token: "demo-token",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "demo-refresh",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      } as any);
      setProfile(DEMO_PROFILE);
      setIsAdmin(true);
      setLoading(false);
      return;
    }

    // 2) Supabase Auth state listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (!session) { reset(); setLoading(false); return; }
      setTimeout(async () => {
        try {
          const [{ data: profile }, { data: roles }] = await Promise.all([
            supabase.from("profiles").select("id, display_name, username, avatar_url").eq("id", session.user.id).maybeSingle(),
            supabase.from("user_roles").select("role").eq("user_id", session.user.id),
          ]);
          setProfile(profile ?? null);
          setIsAdmin(!!roles?.some((r) => r.role === "admin"));
        } catch {
          setProfile({
            id: session.user.id,
            display_name: session.user.user_metadata?.full_name || session.user.email?.split("@")[0] || "User",
            username: session.user.email?.split("@")[0] || "user",
            avatar_url: null,
          });
        } finally {
          setLoading(false);
        }
      }, 0);
    });

    // 3) Check existing Supabase session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (!session) setLoading(false);
    }).catch(() => {
      setLoading(false);
    });

    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <>{children}</>;
};
