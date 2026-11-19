import { useEffect, useRef, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { useAuth } from "@/store/auth";
import { PageHeader } from "@/components/wink/PageHeader";
import { EmptyState } from "@/components/wink/EmptyState";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { initials, timeAgo } from "@/lib/format";
import { Send, MessagesSquare, ArrowLeft, ShieldCheck, Lock } from "lucide-react";
import { MOCK_CONVERSATIONS, MOCK_MESSAGES } from "@/lib/mockData";

interface Conv {
  id: string;
  task_id: string;
  poster_id: string;
  worker_id: string;
  last_message_at: string;
  task?: { title: string } | null;
  other?: { id: string; display_name: string | null; avatar_url: string | null } | null;
}
interface Msg {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

export default function Messages() {
  const { user } = useAuth();
  const { conversationId } = useParams();
  const nav = useNavigate();
  const [convs, setConvs] = useState<Conv[] | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [body, setBody] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const { data } = await supabase
          .from("conversations")
          .select("id, task_id, poster_id, worker_id, last_message_at, tasks(title)")
          .or(`poster_id.eq.${user.id},worker_id.eq.${user.id}`)
          .order("last_message_at", { ascending: false });
        const list = (data ?? []) as any[];
        if (list.length === 0) {
          setConvs(MOCK_CONVERSATIONS as any);
          return;
        }
        const ids = Array.from(new Set(list.map((c) => (c.poster_id === user.id ? c.worker_id : c.poster_id))));
        const { data: profs } = await supabase
          .from("profiles")
          .select("id,display_name,avatar_url")
          .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
        const profMap = new Map((profs ?? []).map((p: any) => [p.id, p]));
        setConvs(
          list.map((c: any) => ({
            ...c,
            task: c.tasks,
            other: profMap.get(c.poster_id === user.id ? c.worker_id : c.poster_id) ?? null,
          }))
        );
      } catch {
        setConvs(MOCK_CONVERSATIONS as any);
      }
    })();
  }, [user]);

  useEffect(() => {
    if (!conversationId) {
      if (convs && convs.length > 0 && window.innerWidth >= 768) {
        nav(`/messages/${convs[0].id}`, { replace: true });
      }
      setMessages([]);
      return;
    }
    let active = true;
    (async () => {
      try {
        const { data } = await supabase
          .from("messages")
          .select("*")
          .eq("conversation_id", conversationId)
          .order("created_at");
        if (active) {
          if (!data || data.length === 0) {
            setMessages(MOCK_MESSAGES[conversationId] || []);
          } else {
            setMessages((data ?? []) as Msg[]);
          }
        }
      } catch {
        if (active) setMessages(MOCK_MESSAGES[conversationId] || []);
      }
    })();

    if (isSupabaseConfigured) {
      const channel = supabase
        .channel(`conv:${conversationId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` },
          (payload) => setMessages((m) => [...m, payload.new as Msg])
        )
        .subscribe();
      return () => {
        active = false;
        supabase.removeChannel(channel);
      };
    }
  }, [conversationId, convs, nav]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !conversationId || !body.trim()) return;
    const text = body.trim();
    setBody("");
    const optimistic: Msg = {
      id: `tmp-${Date.now()}`,
      conversation_id: conversationId,
      sender_id: user.id,
      body: text,
      created_at: new Date().toISOString(),
    };
    setMessages((m) => [...m, optimistic]);

    if (!isSupabaseConfigured) return;

    const { error } = await supabase
      .from("messages")
      .insert({ conversation_id: conversationId, sender_id: user.id, body: text });
    if (error) {
      console.warn("Message send error:", error);
    }
  };

  const active = convs?.find((c) => c.id === conversationId) ?? null;

  return (
    <div>
      <PageHeader
        title="Direct messages"
        subtitle="Coordinate task scope, logistics, and milestone progress safely in one place."
      />

      <div className="px-4 pb-12 md:px-8">
        <div className="grid gap-4 md:grid-cols-[320px_1fr] lg:grid-cols-[360px_1fr]">
          {/* Conversation List */}
          <div
            className={`rounded-2xl border border-border bg-card overflow-hidden shadow-xs ${
              conversationId ? "hidden md:block" : "block"
            }`}
          >
            <div className="border-b border-border/80 p-4">
              <h2 className="text-sm font-bold tracking-tight text-foreground">Active Task Threads</h2>
            </div>

            <div className="max-h-[70vh] overflow-y-auto divide-y divide-border/60">
              {convs === null && (
                <div className="space-y-3 p-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-16 rounded-xl" />
                  ))}
                </div>
              )}

              {convs?.length === 0 && (
                <div className="p-6">
                  <EmptyState
                    icon={MessagesSquare}
                    title="No messages yet"
                    body="Direct chats open automatically as soon as a task proposal is accepted."
                  />
                </div>
              )}

              {convs?.map((c) => {
                const isSelected = c.id === conversationId;
                return (
                  <Link
                    key={c.id}
                    to={`/messages/${c.id}`}
                    className={`flex items-start gap-3 p-3.5 transition-colors hover:bg-muted/50 ${
                      isSelected ? "bg-primary/5 border-l-2 border-primary" : ""
                    }`}
                  >
                    <Avatar className="h-10 w-10 border border-border shrink-0 mt-0.5">
                      <AvatarImage src={c.other?.avatar_url ?? undefined} />
                      <AvatarFallback className="font-semibold text-xs">
                        {initials(c.other?.display_name)}
                      </AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-semibold text-sm text-foreground">
                          {c.other?.display_name ?? "User"}
                        </span>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {timeAgo(c.last_message_at)}
                        </span>
                      </div>
                      <p className="truncate text-xs text-muted-foreground mt-0.5">
                        {c.task?.title ?? "Task coordination"}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Active Thread Panel */}
          <div
            className={`flex h-[75vh] flex-col rounded-2xl border border-border bg-card shadow-xs overflow-hidden ${
              !conversationId ? "hidden md:flex" : "flex"
            }`}
          >
            {!conversationId ? (
              <div className="m-auto p-8 text-center text-muted-foreground max-w-sm">
                <MessagesSquare className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
                <h3 className="font-display text-base font-bold text-foreground">Select a conversation</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Pick a task thread from the left to coordinate with your client or specialist.
                </p>
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="flex items-center justify-between border-b border-border/80 px-4 py-3 bg-card">
                  <div className="flex items-center gap-3 min-w-0">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="md:hidden h-8 w-8 shrink-0"
                      onClick={() => nav("/messages")}
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </Button>

                    <Avatar className="h-9 w-9 border border-border shrink-0">
                      <AvatarImage src={active?.other?.avatar_url ?? undefined} />
                      <AvatarFallback className="font-semibold text-xs">
                        {initials(active?.other?.display_name)}
                      </AvatarFallback>
                    </Avatar>

                    <div className="min-w-0">
                      <div className="truncate font-bold text-sm text-foreground flex items-center gap-1.5">
                        {active?.other?.display_name ?? "Specialist"}
                        <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                      </div>
                      {active?.task && (
                        <Link
                          to={`/tasks/${active.task_id}`}
                          className="truncate text-xs text-primary hover:underline block max-w-md"
                        >
                          Task: {active.task.title}
                        </Link>
                      )}
                    </div>
                  </div>

                  <div className="hidden sm:flex items-center gap-1 text-[11px] text-muted-foreground font-medium bg-secondary px-2.5 py-1 rounded-full">
                    <Lock className="h-3 w-3 text-primary" />
                    Escrow Protected
                  </div>
                </div>

                {/* Escrow advisory warning */}
                <div className="bg-primary/5 border-b border-primary/10 px-4 py-2 text-[11px] text-foreground/80 flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>
                    Keep all project details and agreements here. Never share external direct payments outside Wink.
                  </span>
                </div>

                {/* Messages Body */}
                <div className="flex-1 space-y-3.5 overflow-y-auto p-4 sm:p-5">
                  {messages.map((m) => {
                    const mine = m.sender_id === user?.id;
                    return (
                      <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                            mine
                              ? "bg-primary text-primary-foreground shadow-xs"
                              : "bg-muted text-foreground"
                          }`}
                        >
                          <div className="whitespace-pre-wrap">{m.body}</div>
                          <div
                            className={`mt-1 text-[10px] text-right ${
                              mine ? "text-primary-foreground/75" : "text-muted-foreground"
                            }`}
                          >
                            {timeAgo(m.created_at)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* Message Input */}
                <form onSubmit={send} className="flex items-center gap-2 border-t border-border/80 p-3 bg-card">
                  <Input
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Type an update, question, or milestone note..."
                    className="bg-background"
                  />
                  <Button type="submit" size="icon" disabled={!body.trim()} aria-label="Send message" className="shrink-0">
                    <Send className="h-4 w-4" />
                  </Button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}