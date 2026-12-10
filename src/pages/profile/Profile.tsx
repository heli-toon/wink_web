import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { initials, timeAgo } from "@/lib/format";
import { Star, Edit3, Check } from "lucide-react";
import { toast } from "sonner";

interface Review {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  reviewerId: string;
  reviewerName?: string | null;
  reviewerAvatar?: string | null;
}

interface ProfileResponse {
  userId: string;
  displayName: string | null;
  username: string | null;
  avatarUrl: string | null;
  bio: string | null;
  locationLabel: string | null;
  averageRating: string | number | null;
  reviewCount: number | null;
  reviews: Review[];
}

export default function Profile() {
  const { userId } = useParams();
  const { user, profile: me, setProfile } = useAuth();
  const id = userId ?? user?.id ?? null;
  const isMe = Boolean(user && id === user.id);
  const [p, setP] = useState<ProfileResponse | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ displayName: "", bio: "", locationLabel: "" });

  useEffect(() => {
    if (!id) return;
    api
      .get<ProfileResponse>(`/profiles/${id}`)
      .then((prof) => {
        setP(prof);
        setForm({
          displayName: prof.displayName ?? "",
          bio: prof.bio ?? "",
          locationLabel: prof.locationLabel ?? "",
        });
      })
      .catch((err) => {
        toast.error(err instanceof ApiError ? err.message : "Failed to load profile");
      });
  }, [id]);

  const save = async () => {
    if (!user) return;
    try {
      const updated = await api.patch<ProfileResponse>("/profiles/me", form);
      toast.success("Profile saved");
      setP((prev) => (prev ? { ...prev, ...updated } : prev));
      if (me) setProfile({ ...me, display_name: form.displayName });
      setEditing(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to save profile");
    }
  };

  if (!p) return <div className="p-8"><Skeleton className="h-48 rounded-2xl" /></div>;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar className="h-20 w-20">
            <AvatarImage src={p.avatarUrl ?? undefined} />
            <AvatarFallback className="text-xl">{initials(p.displayName)}</AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <h1 className="font-display text-2xl font-bold">{p.displayName ?? "User"}</h1>
            <p className="text-sm text-muted-foreground">
              @{p.username ?? "user"}{p.locationLabel ? ` · ${p.locationLabel}` : ""}
            </p>
            <div className="mt-1 inline-flex items-center gap-1 text-sm">
              <Star className="h-4 w-4 fill-accent text-accent" /> {Number(p.averageRating ?? 0).toFixed(1)}
              <span className="text-muted-foreground">({p.reviewCount ?? 0} reviews)</span>
            </div>
          </div>
          {isMe && (
            <Button variant={editing ? "default" : "outline"} onClick={() => (editing ? save() : setEditing(true))}>
              {editing ? <><Check className="h-4 w-4" /> Save</> : <><Edit3 className="h-4 w-4" /> Edit</>}
            </Button>
          )}
        </div>

        {editing ? (
          <div className="mt-6 grid gap-3">
            <div><Label>Display name</Label><Input value={form.displayName} onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))} /></div>
            <div><Label>Location</Label><Input value={form.locationLabel} onChange={(e) => setForm((f) => ({ ...f, locationLabel: e.target.value }))} /></div>
            <div><Label>Bio</Label><Textarea rows={4} value={form.bio} onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))} /></div>
          </div>
        ) : (
          p.bio && <p className="mt-5 whitespace-pre-wrap text-sm text-muted-foreground">{p.bio}</p>
        )}
      </div>

      <h2 className="mt-8 font-display text-xl font-bold">Reviews</h2>
      <div className="mt-3 space-y-3">
        {p.reviews.length === 0 && <p className="text-sm text-muted-foreground">No reviews yet.</p>}
        {p.reviews.map((r) => (
          <div key={r.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
              <Avatar className="h-8 w-8">
                <AvatarImage src={r.reviewerAvatar ?? undefined} />
                <AvatarFallback>{initials(r.reviewerName)}</AvatarFallback>
              </Avatar>
              <Link to={`/u/${r.reviewerId}`} className="font-semibold hover:underline">{r.reviewerName ?? "User"}</Link>
              <span className="text-xs text-muted-foreground">{timeAgo(r.createdAt)}</span>
              <span className="ml-auto inline-flex items-center gap-1 text-sm"><Star className="h-3 w-3 fill-accent text-accent" /> {r.rating}</span>
            </div>
            {r.comment && <p className="mt-2 text-sm text-muted-foreground">{r.comment}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
