import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, ApiError, setAuthTokens } from "@/lib/api";
import { useAuth, type AppRole } from "@/store/auth";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

const schema = z.object({
  display_name: z.string().min(2, "At least 2 characters"),
  email: z.string().email(),
  password: z.string().min(6, "Min 6 characters"),
});
type FormVals = z.infer<typeof schema>;

interface RegisterResponse {
  user: { id: string; email: string; roles: AppRole[] };
  profile: {
    userId: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    averageRating: string;
  };
  accessToken: string;
  refreshToken: string;
}

export default function SignUp() {
  const nav = useNavigate();
  const [loading, setLoading] = useState(false);
  const { setSession, setProfile, setLoading: setAuthLoading } = useAuth();
  const form = useForm<FormVals>({ resolver: zodResolver(schema), defaultValues: { display_name: "", email: "", password: "" } });

  const onSubmit = async (vals: FormVals) => {
    setLoading(true);
    try {
      const data = await api.post<RegisterResponse>("/auth/register", {
        displayName: vals.display_name,
        email: vals.email,
        password: vals.password,
        platform: "web",
      });
      setAuthTokens(data.accessToken, data.refreshToken);
      setSession({ accessToken: data.accessToken, user: data.user });
      setProfile({
        id: data.profile.userId,
        display_name: data.profile.displayName,
        username: data.profile.username,
        avatar_url: data.profile.avatarUrl,
        average_rating: Number(data.profile.averageRating),
      });
      setAuthLoading(false);
      toast.success("Account created — you're in!");
      nav("/dashboard", { replace: true });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Failed to create account";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-hero flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2">
          <img src="/logo.svg" alt="Wink" className="h-9 w-9" />
          <span className="font-display text-2xl font-bold">Wink</span>
        </Link>
        <div className="rounded-2xl border border-border bg-card p-8 shadow-floating">
          <h1 className="font-display text-3xl font-bold">Create your account</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">Post tasks or earn by completing them.</p>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField control={form.control} name="display_name" render={({ field }) => (
                <FormItem><FormLabel>Full Name or Business Name</FormLabel><FormControl><Input placeholder="e.g. Alex Quaye" autoComplete="name" {...field} /></FormControl><FormMessage /></FormItem>
              )}/>
              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem><FormLabel>Email</FormLabel><FormControl><Input type="email" placeholder="you@example.com" autoComplete="email" {...field} /></FormControl><FormMessage /></FormItem>
              )}/>
              <FormField control={form.control} name="password" render={({ field }) => (
                <FormItem><FormLabel>Password</FormLabel><FormControl><Input type="password" placeholder="••••••••" autoComplete="new-password" {...field} /></FormControl><FormMessage /></FormItem>
              )}/>
              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />} Create account
              </Button>
            </form>
          </Form>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already have an account? <Link to="/auth/sign-in" className="font-semibold text-primary hover:underline">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
