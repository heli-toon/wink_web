import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { PageHeader } from "@/components/wink/PageHeader";
import { TaskCard, type TaskCardData } from "@/components/wink/TaskCard";
import { EmptyState } from "@/components/wink/EmptyState";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Plus, ListTodo, Briefcase, Star, ShieldCheck, Compass, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

interface MyTasksResponse {
  posted: TaskCardData[];
  working: TaskCardData[];
  bookmarked: TaskCardData[];
}

export default function Dashboard() {
  const { user, profile } = useAuth();
  const nav = useNavigate();
  const [posted, setPosted] = useState<TaskCardData[] | null>(null);
  const [working, setWorking] = useState<TaskCardData[] | null>(null);

  useEffect(() => {
    if (!user) return;
    api
      .get<MyTasksResponse>("/tasks/mine")
      .then((res) => {
        setPosted(res.posted);
        setWorking(res.working);
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : "Failed to load dashboard");
        setPosted([]);
        setWorking([]);
      });
  }, [user]);

  const firstName = profile?.display_name?.split(" ")[0] ?? "there";

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${firstName}`}
        subtitle="Manage your posted tasks, active jobs, and escrow milestones."
        action={
          <div className="flex items-center gap-2.5">
            <Button variant="outline" onClick={() => nav("/tasks")} className="hidden sm:inline-flex bg-card">
              <Compass className="mr-1.5 h-4 w-4 text-muted-foreground" /> Browse tasks
            </Button>
            <Button asChild className="shadow-sm font-semibold">
              <Link to="/tasks/new">
                <Plus className="mr-1.5 h-4 w-4" /> Post a task
              </Link>
            </Button>
          </div>
        }
      />

      <div className="px-4 md:px-8 space-y-8">
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Tasks Posted</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <ListTodo className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 font-display text-2xl font-bold text-foreground">
              {posted?.length ?? "—"}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">Jobs you created</div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Active Work</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <Briefcase className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 font-display text-2xl font-bold text-foreground">
              {working?.length ?? "—"}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">Jobs you're hired for</div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Rating & Trust</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500">
                <Star className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 font-display text-2xl font-bold text-foreground flex items-center gap-1.5">
              {profile?.average_rating ? Number(profile.average_rating).toFixed(1) : "0.0"}
              <span className="text-xs font-medium text-muted-foreground">/ 5.0</span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Verified profile
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Escrow Status</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <CheckCircle2 className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 font-display text-2xl font-bold text-foreground">
              Secured
            </div>
            <div className="mt-1 text-xs text-muted-foreground">Paystack payment protected</div>
          </div>
        </div>

        <Tabs defaultValue="posted" className="space-y-6">
          <TabsList className="bg-secondary p-1 rounded-xl">
            <TabsTrigger value="posted" className="rounded-lg text-xs font-semibold data-[state=active]:bg-card">
              Tasks I Posted ({posted?.length ?? 0})
            </TabsTrigger>
            <TabsTrigger value="working" className="rounded-lg text-xs font-semibold data-[state=active]:bg-card">
              Tasks I'm Working On ({working?.length ?? 0})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="posted" className="grid gap-4 pb-14 md:grid-cols-2">
            {posted === null &&
              Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-40 rounded-2xl" />
              ))}
            {posted?.length === 0 && (
              <div className="md:col-span-2">
                <EmptyState
                  icon={ListTodo}
                  title="No tasks posted yet"
                  body="Need a job done? Post your first task in under 2 minutes and start receiving quotes from verified specialists."
                  action={{
                    label: "Post a task",
                    onClick: () => nav("/tasks/new"),
                  }}
                />
              </div>
            )}
            {posted?.map((t) => (
              <TaskCard key={t.id} t={t} />
            ))}
          </TabsContent>

          <TabsContent value="working" className="grid gap-4 pb-14 md:grid-cols-2">
            {working === null &&
              Array.from({ length: 2 }).map((_, i) => (
                <Skeleton key={i} className="h-40 rounded-2xl" />
              ))}
            {working?.length === 0 && (
              <div className="md:col-span-2">
                <EmptyState
                  icon={Briefcase}
                  title="No active jobs assigned"
                  body="Browse open tasks in your trade or skill category, submit a proposal, and earn guaranteed pay with escrow."
                  action={{
                    label: "Browse open tasks",
                    onClick: () => nav("/tasks"),
                  }}
                />
              </div>
            )}
            {working?.map((t) => (
              <TaskCard key={t.id} t={t} />
            ))}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
