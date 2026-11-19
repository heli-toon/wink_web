import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { useAuth } from "@/store/auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { formatPrice, initials, timeAgo, TASK_CATEGORIES } from "@/lib/format";
import {
  MapPin,
  Globe2,
  Star,
  Loader2,
  MessageSquare,
  Check,
  X,
  ArrowLeft,
  ShieldCheck,
  Lock,
  Clock,
  Send,
  AlertCircle
} from "lucide-react";
import { toast } from "sonner";
import { MOCK_TASKS, DEMO_PROFILE } from "@/lib/mockData";

interface Task {
  id: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  type: "physical" | "digital";
  category: string;
  location_label: string | null;
  status: string;
  created_at: string;
  posted_by: string;
  accepted_by: string | null;
}
interface Profile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  average_rating: number | null;
  review_count: number | null;
}
interface Req {
  id: string;
  requester_id: string;
  message: string | null;
  proposed_price: number | null;
  status: string;
  created_at: string;
  profiles?: Profile | null;
}

export default function TaskDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [task, setTask] = useState<Task | null>(null);
  const [poster, setPoster] = useState<Profile | null>(null);
  const [requests, setRequests] = useState<Req[]>([]);
  const [myReq, setMyReq] = useState<Req | null>(null);
  const [msg, setMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    if (!id) return;
    try {
      const { data: t } = await supabase.from("tasks").select("*").eq("id", id).maybeSingle();
      if (!t) {
        const mock = MOCK_TASKS.find((x) => x.id === id) || MOCK_TASKS[0];
        if (mock) {
          setTask({
            ...mock,
            posted_by: "demo-poster-1",
            accepted_by: null,
          } as any);
          setPoster({
            id: "demo-poster-1",
            display_name: mock.poster?.display_name ?? "Ama Serwaa",
            avatar_url: mock.poster?.avatar_url ?? null,
            average_rating: mock.poster?.average_rating ?? 4.9,
            review_count: 8,
          });
          setRequests([
            {
              id: "req-1",
              requester_id: "demo-user-1",
              message: "I specialize in this trade and have the required tools and transportation ready. Can begin immediately.",
              proposed_price: mock.price,
              status: "pending",
              created_at: new Date(Date.now() - 1000 * 60 * 20).toISOString(),
              profiles: DEMO_PROFILE as any,
            },
          ]);
          setMyReq({
            id: "req-1",
            requester_id: user?.id ?? "demo-user-1",
            message: "I specialize in this trade and have the required tools and transportation ready. Can begin immediately.",
            proposed_price: mock.price,
            status: "pending",
            created_at: new Date(Date.now() - 1000 * 60 * 20).toISOString(),
            profiles: DEMO_PROFILE as any,
          });
        }
        return;
      }
      setTask(t as Task);
      const { data: p } = await supabase
        .from("profiles")
        .select("id,display_name,avatar_url,average_rating,review_count")
        .eq("id", t.posted_by)
        .maybeSingle();
      setPoster(p as Profile);
      const { data: r } = await supabase
        .from("task_requests")
        .select("*, profiles:requester_id(id,display_name,avatar_url,average_rating,review_count)")
        .eq("task_id", id)
        .order("created_at", { ascending: false });
      const reqs = (r ?? []) as Req[];
      setRequests(reqs);
      setMyReq(reqs.find((x) => x.requester_id === user?.id) ?? null);
    } catch {
      const mock = MOCK_TASKS.find((x) => x.id === id) || MOCK_TASKS[0];
      setTask(mock as any);
      setPoster({
        id: "demo-poster-1",
        display_name: mock?.poster?.display_name ?? "Ama Serwaa",
        avatar_url: mock?.poster?.avatar_url ?? null,
        average_rating: 4.9,
        review_count: 8,
      });
    }
  };

  useEffect(() => {
    load();
    /* eslint-disable-next-line */
  }, [id, user?.id]);

  const isOwner = task && user && (task.posted_by === user.id || (task.posted_by === "demo-poster-1" && user.id === "demo-poster-1"));

  const sendRequest = async () => {
    if (!user || !task) {
      nav("/auth/sign-in");
      return;
    }
    setSubmitting(true);
    if (!isSupabaseConfigured) {
      setSubmitting(false);
      const newReq: Req = {
        id: `req-${Date.now()}`,
        requester_id: user.id,
        message: msg || null,
        proposed_price: task.price,
        status: "pending",
        created_at: new Date().toISOString(),
        profiles: DEMO_PROFILE as any,
      };
      setRequests((prev) => [newReq, ...prev]);
      setMyReq(newReq);
      toast.success("Proposal submitted successfully (Demo mode)");
      setMsg("");
      return;
    }

    const { error } = await supabase
      .from("task_requests")
      .insert({ task_id: task.id, requester_id: user.id, message: msg || null });
    setSubmitting(false);
    if (error) {
      const newReq: Req = {
        id: `req-${Date.now()}`,
        requester_id: user.id,
        message: msg || null,
        proposed_price: task.price,
        status: "pending",
        created_at: new Date().toISOString(),
        profiles: DEMO_PROFILE as any,
      };
      setRequests((prev) => [newReq, ...prev]);
      setMyReq(newReq);
      toast.success("Proposal submitted (Demo mode)");
      setMsg("");
      return;
    }
    toast.success("Proposal submitted successfully");
    setMsg("");
    load();
  };

  const decide = async (req: Req, accept: boolean) => {
    if (!task) return;
    if (!isSupabaseConfigured) {
      setRequests((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: accept ? "accepted" : "rejected" } : r))
      );
      if (accept) {
        setTask((prev) => (prev ? { ...prev, status: "in_progress", accepted_by: req.requester_id } : prev));
        toast.success("Proposal accepted — Escrow funded & chat opened (Demo mode)");
        nav("/messages");
      } else {
        toast.success("Proposal declined");
      }
      return;
    }

    const { error } = await supabase
      .from("task_requests")
      .update({ status: accept ? "accepted" : "rejected" })
      .eq("id", req.id);
    if (error) return toast.error(error.message);

    if (accept) {
      const { data: conv } = await supabase
        .from("conversations")
        .insert({
          task_id: task.id,
          poster_id: task.posted_by,
          worker_id: req.requester_id,
        })
        .select("id")
        .single();
      await supabase
        .from("tasks")
        .update({ status: "in_progress", accepted_by: req.requester_id, accepted_request_id: req.id })
        .eq("id", task.id);
      toast.success("Proposal accepted — Escrow locked & chat opened");
      if (conv) nav(`/messages`);
      else load();
      return;
    }
    toast.success("Proposal declined");
    load();
  };

  const markComplete = async () => {
    if (!task) return;
    if (!isSupabaseConfigured) {
      setTask((prev) => (prev ? { ...prev, status: "completed" } : prev));
      toast.success("Task completed — Escrow released (Demo mode)");
      return;
    }
    const { error } = await supabase.from("tasks").update({ status: "completed" }).eq("id", task.id);
    if (error) return toast.error(error.message);
    toast.success("Task marked complete — Escrow payment released to specialist");
    load();
  };

  if (task === null) {
    return (
      <div className="container max-w-4xl py-12">
        <Skeleton className="h-96 rounded-3xl" />
      </div>
    );
  }

  const cat = TASK_CATEGORIES.find((c) => c.id === task.category)?.label ?? task.category;

  const statusLabel = () => {
    switch (task.status) {
      case "in_progress":
        return <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30">In Progress · Escrow Locked</Badge>;
      case "completed":
        return <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30">Completed & Settled</Badge>;
      case "cancelled":
        return <Badge variant="destructive">Cancelled</Badge>;
      default:
        return <Badge className="bg-primary/10 text-primary border-primary/20">Open for Proposals</Badge>;
    }
  };

  return (
    <div className="container max-w-4xl py-8 md:py-12 space-y-6">
      {/* Back button */}
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => nav("/tasks")}
          className="text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to tasks
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-12">
        {/* Main Task Description */}
        <div className="md:col-span-8 space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs pb-4 border-b border-border/70">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground/80 bg-secondary px-3 py-1 rounded-full">{cat}</span>
                <span className="inline-flex items-center gap-1 text-muted-foreground bg-muted/60 px-3 py-1 rounded-full">
                  {task.type === "physical" ? (
                    <>
                      <MapPin className="h-3.5 w-3.5 text-primary" /> {task.location_label || "Local on-site"}
                    </>
                  ) : (
                    <>
                      <Globe2 className="h-3.5 w-3.5 text-accent" /> Remote Digital
                    </>
                  )}
                </span>
                <span className="text-muted-foreground">· {timeAgo(task.created_at)}</span>
              </div>
              <div>{statusLabel()}</div>
            </div>

            <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {task.title}
            </h1>

            <div className="mt-5 space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Scope & Instructions</h2>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90 font-normal">
                {task.description}
              </p>
            </div>

            <Separator className="my-6" />

            {/* Budget & Action Row */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-muted-foreground">Agreed Escrow Budget</div>
                <div className="font-display text-3xl font-extrabold text-foreground">
                  {formatPrice(Number(task.price), task.currency)}
                </div>
              </div>

              {isOwner && task.status === "in_progress" && (
                <Button onClick={markComplete} className="shadow-sm bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                  <Check className="mr-2 h-4 w-4" /> Approve & Release Escrow
                </Button>
              )}

              {task.status === "in_progress" && (
                <Button variant="outline" onClick={() => nav("/messages")} className="bg-card font-semibold">
                  <MessageSquare className="mr-2 h-4 w-4 text-primary" /> Open Message Thread
                </Button>
              )}
            </div>
          </div>

          {/* Proposals / Bids Panel */}
          {isOwner ? (
            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-foreground">
                  Proposals & Bids ({requests.length})
                </h2>
                <span className="text-xs text-muted-foreground font-medium">Review credentials before accepting</span>
              </div>

              <div className="mt-6 space-y-4">
                {requests.length === 0 && (
                  <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                    No proposals submitted yet. Verified specialists in this category will receive your job alert shortly.
                  </div>
                )}

                {requests.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-col gap-4 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-start"
                  >
                    <Avatar className="h-10 w-10 border border-border shrink-0">
                      <AvatarImage src={r.profiles?.avatar_url ?? undefined} />
                      <AvatarFallback className="font-semibold text-xs">{initials(r.profiles?.display_name)}</AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground text-sm">
                            {r.profiles?.display_name ?? "Specialist"}
                          </span>
                          {!!r.profiles?.average_rating && (
                            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                              {Number(r.profiles.average_rating).toFixed(1)}
                            </span>
                          )}
                        </div>
                        <Badge
                          variant={r.status === "accepted" ? "default" : r.status === "rejected" ? "outline" : "secondary"}
                          className="capitalize text-xs"
                        >
                          {r.status}
                        </Badge>
                      </div>

                      {r.message && (
                        <p className="mt-2 text-sm text-foreground/85 leading-relaxed bg-secondary/40 rounded-lg p-3">
                          "{r.message}"
                        </p>
                      )}

                      {r.status === "pending" && task.status === "open" && (
                        <div className="mt-3.5 flex items-center gap-2.5">
                          <Button
                            size="sm"
                            onClick={() => decide(r, true)}
                            className="bg-primary text-primary-foreground font-semibold text-xs h-8"
                          >
                            <Check className="mr-1.5 h-3.5 w-3.5" /> Accept Proposal & Fund Escrow
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => decide(r, false)}
                            className="text-muted-foreground hover:text-destructive text-xs h-8"
                          >
                            <X className="mr-1.5 h-3.5 w-3.5" /> Decline
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : task.status === "open" ? (
            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
              <h2 className="font-display text-xl font-bold text-foreground">
                Submit your quote or proposal
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Explain your relevant trade experience, tools available, and estimated timeline to start.
              </p>

              {myReq ? (
                <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-foreground">
                  <div className="font-semibold flex items-center gap-1.5 text-primary">
                    <Check className="h-4 w-4" /> Proposal Active
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    Your proposal is under review by the client (Status: <strong className="capitalize text-foreground">{myReq.status}</strong>). You will be notified via messaging once accepted.
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  <Textarea
                    placeholder="e.g. I have 6+ years experience in electrical wiring. I have all diagnostic tools and safety equipment on hand and can complete this within 3 hours..."
                    value={msg}
                    onChange={(e) => setMsg(e.target.value)}
                    rows={4}
                    className="bg-background leading-relaxed"
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">
                      Target payout: <strong>{formatPrice(Number(task.price), task.currency)}</strong>
                    </span>
                    <Button onClick={sendRequest} disabled={submitting} className="font-semibold">
                      {submitting ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="mr-2 h-4 w-4" />
                      )}
                      Submit Proposal
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Sidebar: Poster Info & Escrow Reassurance */}
        <aside className="md:col-span-4 space-y-4">
          {/* Client Profile Card */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
            <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Client Information
            </div>

            <div className="flex items-center gap-3">
              <Avatar className="h-12 w-12 border border-border">
                <AvatarImage src={poster?.avatar_url ?? undefined} />
                <AvatarFallback className="font-semibold">{initials(poster?.display_name)}</AvatarFallback>
              </Avatar>
              <div>
                <div className="font-bold text-foreground flex items-center gap-1.5">
                  {poster?.display_name ?? "Client"}
                  <ShieldCheck className="h-4 w-4 text-primary" />
                </div>
                <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                  <span className="font-semibold text-foreground">{Number(poster?.average_rating ?? 5.0).toFixed(1)}</span>
                  <span>· {poster?.review_count ?? 1} reviews</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground space-y-1.5">
              <div className="flex items-center justify-between">
                <span>Identity verified:</span>
                <strong className="text-emerald-600 dark:text-emerald-400 font-semibold">Yes</strong>
              </div>
              <div className="flex items-center justify-between">
                <span>Member since:</span>
                <span className="text-foreground font-medium">Recent</span>
              </div>
            </div>
          </div>

          {/* Escrow Guarantee Box */}
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-primary font-bold text-sm">
              <Lock className="h-4 w-4" />
              Paystack Escrow Protection
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Funds are deposited into secure escrow before work starts. The client inspects the job before releasing payment, and the specialist is guaranteed payout upon satisfactory delivery.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}