import { useEffect, useMemo, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { TaskCard, type TaskCardData } from "@/components/wink/TaskCard";
import { PageHeader } from "@/components/wink/PageHeader";
import { EmptyState } from "@/components/wink/EmptyState";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, Plus, Compass, X, SlidersHorizontal, ArrowUpDown } from "lucide-react";
import { TASK_CATEGORIES } from "@/lib/format";
import { MOCK_TASKS } from "@/lib/mockData";

export default function Browse() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const [tasks, setTasks] = useState<TaskCardData[] | null>(null);
  const [q, setQ] = useState(params.get("q") ?? "");
  const [sortBy, setSortBy] = useState<"newest" | "price_high" | "price_low">("newest");

  const category = params.get("category") ?? "all";
  const type = params.get("type") ?? "all";

  useEffect(() => {
    let active = true;
    setTasks(null);
    (async () => {
      let qb = supabase
        .from("tasks")
        .select("id,title,description,price,currency,type,category,location_label,status,created_at, posted_by, profiles:posted_by(display_name,avatar_url,average_rating)")
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(50);
      if (category !== "all") qb = qb.eq("category", category);
      if (type !== "all") qb = qb.eq("type", type as "physical" | "digital");
      const { data, error } = await qb;
      if (!active) return;
      if (error || !data || data.length === 0) {
        let fallback = [...MOCK_TASKS];
        if (category !== "all") fallback = fallback.filter((t) => t.category === category);
        if (type !== "all") fallback = fallback.filter((t) => t.type === type);
        setTasks(fallback);
        return;
      }
      const mapped = (data ?? []).map((d: any) => ({ ...d, poster: d.profiles })) as TaskCardData[];
      setTasks(mapped);
    })();
    return () => { active = false; };
  }, [category, type]);

  const filtered = useMemo(() => {
    if (!tasks) return null;
    let list = [...tasks];
    const s = q.trim().toLowerCase();
    if (s) {
      list = list.filter((t) => t.title.toLowerCase().includes(s) || t.description.toLowerCase().includes(s));
    }
    if (sortBy === "price_high") {
      list.sort((a, b) => Number(b.price) - Number(a.price));
    } else if (sortBy === "price_low") {
      list.sort((a, b) => Number(a.price) - Number(b.price));
    } else {
      list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }
    return list;
  }, [tasks, q, sortBy]);

  const setFilter = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v === "all") next.delete(k); else next.set(k, v);
    setParams(next, { replace: true });
  };

  const resetFilters = () => {
    setQ("");
    setParams(new URLSearchParams(), { replace: true });
  };

  const hasActiveFilters = category !== "all" || type !== "all" || q.trim().length > 0;

  return (
    <div>
      <PageHeader
        title="Explore open tasks"
        subtitle="Discover verified opportunities across skilled trades, field services, and remote freelancing."
        action={
          <Button onClick={() => nav("/tasks/new")} className="shadow-sm">
            <Plus className="mr-1.5 h-4 w-4" /> Post a task
          </Button>
        }
      />

      <div className="px-4 md:px-8 space-y-6">
        {/* Filter Toolbar */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-3.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by trade, skill, or keyword (e.g. electrical, plumbing, design)..."
                className="pl-10 pr-9 bg-background"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => setQ("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Category Select */}
            <Select value={category} onValueChange={(v) => setFilter("category", v)}>
              <SelectTrigger className="w-full sm:w-[190px] bg-background">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {TASK_CATEGORIES.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Sort Order */}
            <Select value={sortBy} onValueChange={(v: "newest" | "price_high" | "price_low") => setSortBy(v)}>
              <SelectTrigger className="w-full sm:w-[170px] bg-background">
                <div className="flex items-center gap-1.5">
                  <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />
                  <SelectValue />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest first</SelectItem>
                <SelectItem value="price_high">Highest budget</SelectItem>
                <SelectItem value="price_low">Lowest budget</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Quick Segmented Type Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/70 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-muted-foreground mr-1">Scope:</span>
              <button
                type="button"
                onClick={() => setFilter("type", "all")}
                className={`rounded-lg px-3 py-1 font-semibold transition-colors ${
                  type === "all"
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                All Jobs
              </button>
              <button
                type="button"
                onClick={() => setFilter("type", "physical")}
                className={`rounded-lg px-3 py-1 font-semibold transition-colors ${
                  type === "physical"
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                On-Site & Physical
              </button>
              <button
                type="button"
                onClick={() => setFilter("type", "digital")}
                className={`rounded-lg px-3 py-1 font-semibold transition-colors ${
                  type === "digital"
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                Remote Digital
              </button>
            </div>

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-7 text-xs text-muted-foreground hover:text-foreground"
              >
                Clear all filters
              </Button>
            )}
          </div>
        </div>

        {/* Results Counter */}
        <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
          <div>
            {filtered !== null && (
              <span>
                Showing <strong className="text-foreground">{filtered.length}</strong> available {filtered.length === 1 ? "task" : "tasks"}
              </span>
            )}
          </div>
          <div className="text-[11px]">
            Protected by Paystack Escrow
          </div>
        </div>

        {/* Grid of Tasks */}
        <div className="grid gap-4 pb-14 md:grid-cols-2">
          {filtered === null &&
            Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-40 rounded-2xl" />
            ))}

          {filtered?.length === 0 && (
            <div className="md:col-span-2">
              <EmptyState
                icon={Compass}
                title="No matching tasks found"
                body="We couldn't find any tasks matching your current filters. Try resetting the filters or be the first to post a new job."
                action={{
                  label: hasActiveFilters ? "Reset filters" : "Post a task",
                  onClick: hasActiveFilters ? resetFilters : () => nav("/tasks/new"),
                }}
              />
            </div>
          )}

          {filtered?.map((t) => (
            <TaskCard key={t.id} t={t} />
          ))}
        </div>
      </div>
    </div>
  );
}