import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api, ApiError } from "@/lib/api";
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
  Send,
  CreditCard,
} from "lucide-react";
import { toast } from "sonner";

interface Profile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  average_rating: number | null;
  review_count: number | null;
  is_verified?: boolean;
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
  poster: Profile | null;
  requests: Req[];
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
  const [paying, setPaying] = useState(false);

  const load = async () => {
    if (!id) return;
    try {
      const data = await api.get<Task>(`/tasks/${id}`);
      setTask(data);
      setPoster(data.poster);
      const reqs = data.requests ?? [];
      setRequests(reqs);
      setMyReq(reqs.find((x) => x.requester_id === user?.id) ?? null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to load task");
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, user?.id]);

  const isOwner = Boolean(task && user && task.posted_by === user.id);
  const isWorker = Boolean(task && user && task.accepted_by === user.id);

  const sendRequest = async () => {
    if (!user || !task) {
      nav("/auth/sign-in");
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/tasks/${task.id}/requests`, { message: msg || null });
      toast.success("Proposal submitted successfully");
      setMsg("");
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to submit proposal");
    } finally {
      setSubmitting(false);
    }
  };

  const decide = async (req: Req, accept: boolean) => {
    if (!task) return;
    try {
      await api.patch(`/requests/${req.id}/decide`, { decision: accept ? "accept" : "reject" });
      if (accept) {
        toast.success("Proposal accepted — Fund escrow to start work");
      } else {
        toast.success("Proposal declined");
      }
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to update proposal");
    }
  };

  const fundEscrow = async () => {
    if (!task) return;
    setPaying(true);
    try {
      const res = await api.post<{ authorizationUrl: string }>("/payments/paystack/initialize", {
        taskId: task.id,
        callbackUrl: `${window.location.origin}/tasks/${task.id}`,
      });
      window.location.href = res.authorizationUrl;
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to initialize Paystack checkout");
      setPaying(false);
    }
  };

  const submitWork = async () => {
    if (!task) return;
    try {
      await api.post(`/tasks/${task.id}/submit`);
      toast.success("Work submitted for client review (72h auto-release timer started)");
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to submit work");
    }
  };

  const markComplete = async () => {
    if (!task) return;
    try {
      await api.post(`/payments/tasks/${task.id}/complete`);
      toast.success("Task marked complete — Escrow credited to specialist wallet");
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to release escrow");
    }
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
      case "awaiting_payment":
        return <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30">Awaiting Escrow Payment</Badge>;
      case "in_progress":
        return <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30">In Progress · Escrow Locked</Badge>;
      case "submitted_for_review":
        return <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30">Submitted for Review</Badge>;
      case "completed":
        return <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30">Completed & Settled</Badge>;
      case "disputed":
        return <Badge variant="destructive">Disputed · Escrow Frozen</Badge>;
      case "cancelled":
        return <Badge variant="destructive">Cancelled</Badge>;
      default:
        return <Badge className="bg-primary/10 text-primary border-primary/20">Open for Proposals</Badge>;
    }
  };

  return (
    <div className="container max-w-4xl py-8 md:py-12 space-y-6">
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

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-muted-foreground">Agreed Escrow Budget</div>
                <div className="font-display text-3xl font-extrabold text-foreground">
                  {formatPrice(Number(task.price), task.currency)}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {isOwner && task.status === "awaiting_payment" && (
                  <Button onClick={fundEscrow} disabled={paying} className="shadow-sm font-semibold">
                    {paying ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CreditCard className="mr-2 h-4 w-4" />}
                    Fund Escrow via Paystack
                  </Button>
                )}

                {isWorker && task.status === "in_progress" && (
                  <Button onClick={submitWork} className="shadow-sm font-semibold">
                    <Check className="mr-2 h-4 w-4" /> Submit Work for Review
                  </Button>
                )}

                {isOwner && ["in_progress", "submitted_for_review"].includes(task.status) && (
                  <Button onClick={markComplete} className="shadow-sm bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                    <Check className="mr-2 h-4 w-4" /> Approve & Release Escrow
                  </Button>
                )}

                {(isOwner || isWorker) && ["awaiting_payment", "in_progress", "submitted_for_review"].includes(task.status) && (
                  <Button variant="outline" onClick={() => nav("/messages")} className="bg-card font-semibold">
                    <MessageSquare className="mr-2 h-4 w-4 text-primary" /> Open Message Thread
                  </Button>
                )}
              </div>
            </div>
          </div>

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
                    No proposals submitted yet.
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
                            <Check className="mr-1.5 h-3.5 w-3.5" /> Accept Proposal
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
                    Your proposal is under review by the client (Status: <strong className="capitalize text-foreground">{myReq.status}</strong>).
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

        <aside className="md:col-span-4 space-y-4">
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
                  <span className="font-semibold text-foreground">{Number(poster?.average_rating ?? 0).toFixed(1)}</span>
                  <span>· {poster?.review_count ?? 0} reviews</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground space-y-1.5">
              <div className="flex items-center justify-between">
                <span>Identity verified:</span>
                <strong className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  {poster?.is_verified ? "Yes" : "Pending"}
                </strong>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-primary font-bold text-sm">
              <Lock className="h-4 w-4" />
              Paystack Escrow Protection
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Funds are deposited into secure escrow before work starts. The client inspects the job before releasing payment (or 72 hours after submission if undisputed).
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
