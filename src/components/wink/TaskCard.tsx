import { Link } from "react-router-dom";
import { MapPin, Globe2, Star, ShieldCheck } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { formatPrice, initials, timeAgo, TASK_CATEGORIES } from "@/lib/format";

export interface TaskCardData {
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
  poster?: { display_name: string | null; avatar_url: string | null; average_rating?: number | null } | null;
}

export const TaskCard = ({ t }: { t: TaskCardData }) => {
  const cat = TASK_CATEGORIES.find((c) => c.id === t.category)?.label ?? t.category;

  const statusBadge = () => {
    switch (t.status) {
      case "awaiting_payment":
        return <Badge variant="secondary" className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20 text-[11px] font-medium">Awaiting Payment</Badge>;
      case "in_progress":
        return <Badge variant="secondary" className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20 text-[11px] font-medium">In Progress</Badge>;
      case "submitted_for_review":
        return <Badge variant="secondary" className="bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20 text-[11px] font-medium">In Review</Badge>;
      case "completed":
        return <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 text-[11px] font-medium">Completed</Badge>;
      case "disputed":
        return <Badge variant="secondary" className="bg-destructive/10 text-destructive text-[11px] font-medium">Disputed</Badge>;
      case "cancelled":
        return <Badge variant="secondary" className="bg-destructive/10 text-destructive text-[11px] font-medium">Cancelled</Badge>;
      default:
        return <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20 text-[11px] font-medium">Open</Badge>;
    }
  };

  return (
    <Link
      to={`/tasks/${t.id}`}
      className="group relative flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-primary/40 hover:shadow-elegant"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-medium text-foreground/80 bg-secondary px-2.5 py-0.5 rounded-full">{cat}</span>
            <span className="inline-flex items-center gap-1 text-muted-foreground bg-muted/60 px-2.5 py-0.5 rounded-full">
              {t.type === "physical" ? (
                <>
                  <MapPin className="h-3 w-3 text-primary shrink-0" />
                  <span className="truncate max-w-[130px]">{t.location_label || "Local on-site"}</span>
                </>
              ) : (
                <>
                  <Globe2 className="h-3 w-3 text-accent shrink-0" />
                  <span>Remote</span>
                </>
              )}
            </span>
          </div>
          {statusBadge()}
        </div>

        <h3 className="mt-3 line-clamp-1 font-display text-base font-bold text-foreground group-hover:text-primary transition-colors">
          {t.title}
        </h3>
        <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground leading-relaxed">
          {t.description}
        </p>
      </div>

      <div className="mt-5 border-t border-border/70 pt-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <Avatar className="h-7 w-7 border border-border">
              <AvatarImage src={t.poster?.avatar_url ?? undefined} alt={t.poster?.display_name ?? "User"} />
              <AvatarFallback className="text-[10px] font-semibold">{initials(t.poster?.display_name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate text-foreground flex items-center gap-1">
                {t.poster?.display_name ?? "Client"}
                <ShieldCheck className="h-3 w-3 text-primary shrink-0" />
              </div>
              <div className="text-[11px] text-muted-foreground">{timeAgo(t.created_at)}</div>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="font-display text-lg font-bold text-foreground tracking-tight">
              {formatPrice(Number(t.price), t.currency)}
            </div>
            <div className="text-[10px] text-muted-foreground flex items-center justify-end gap-1 font-medium">
              Escrow locked
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
};
