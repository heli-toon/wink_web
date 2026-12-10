import { useEffect } from "react";
import { api, clearAuthTokens, getAccessToken, getRefreshToken } from "@/lib/api";
import { useAuth, type AppRole } from "@/store/auth";

interface MeResponse {
  user: { id: string; email: string; roles: AppRole[] };
  profile: {
    userId: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    averageRating: string;
  } | null;
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const { setSession, setProfile, setLoading, reset } = useAuth();

  useEffect(() => {
    localStorage.removeItem("wink_demo_session");

    const token = getAccessToken();
    const refresh = getRefreshToken();
    if (!token && !refresh) {
      setLoading(false);
      return;
    }

    api
      .get<MeResponse>("/auth/me")
      .then((data) => {
        const currentToken = getAccessToken() ?? "";
        setSession({ accessToken: currentToken, user: data.user });
        if (data.profile) {
          setProfile({
            id: data.profile.userId,
            display_name: data.profile.displayName,
            username: data.profile.username,
            avatar_url: data.profile.avatarUrl,
            average_rating: Number(data.profile.averageRating),
          });
        }
      })
      .catch(() => {
        clearAuthTokens();
        reset();
      })
      .finally(() => {
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <>{children}</>;
};
