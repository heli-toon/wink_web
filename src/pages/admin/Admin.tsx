import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { PageHeader } from "@/components/wink/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function Admin() {
  const [users, setUsers] = useState<any[] | null>(null);
  const [tasks, setTasks] = useState<any[] | null>(null);
  const [posts, setPosts] = useState<any[] | null>(null);
  const [errorLogs, setErrorLogs] = useState<any[] | null>(null);
  const [editing, setEditing] = useState<any>({ slug: "", title: "", excerpt: "", content: "", cover_url: "", published: false });

  const refresh = async () => {
    try {
      const [u, t, p, e] = await Promise.all([
        api.get<any[]>("/admin/users"),
        api.get<any[]>("/admin/tasks"),
        api.get<any[]>("/admin/blog"),
        api.get<any[]>("/admin/error-logs"),
      ]);
      setUsers(u);
      setTasks(t);
      setPosts(p);
      setErrorLogs(e);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to load admin data");
      setUsers([]);
      setTasks([]);
      setPosts([]);
      setErrorLogs([]);
    }
  };
  useEffect(() => { refresh(); }, []);

  const savePost = async () => {
    const payload = {
      title: editing.title,
      slug: editing.slug || slugify(editing.title),
      excerpt: editing.excerpt || null,
      content: editing.content,
      coverUrl: editing.cover_url || null,
      published: Boolean(editing.published),
    };
    if (!payload.title || !payload.content) return toast.error("Title and content required");

    try {
      if (editing.id) {
        await api.patch(`/admin/blog/${editing.id}`, payload);
      } else {
        await api.post("/admin/blog", payload);
      }
      toast.success("Saved");
      setEditing({ slug: "", title: "", excerpt: "", content: "", cover_url: "", published: false });
      refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to save post");
    }
  };

  const delPost = async (id: string) => {
    try {
      await api.delete(`/admin/blog/${id}`);
      toast.success("Deleted");
      refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete post");
    }
  };

  const resolveError = async (id: string) => {
    try {
      await api.patch(`/admin/error-logs/${id}/resolve`);
      toast.success("Error marked resolved");
      refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to resolve error");
    }
  };

  return (
    <div>
      <PageHeader title="Admin" subtitle="Manage users, tasks, blog content, and system error logs." />
      <div className="px-4 pb-12 md:px-8">
        <Tabs defaultValue="users">
          <TabsList>
            <TabsTrigger value="users">Users</TabsTrigger>
            <TabsTrigger value="tasks">Tasks</TabsTrigger>
            <TabsTrigger value="blog">Blog</TabsTrigger>
            <TabsTrigger value="errors">Error Logs</TabsTrigger>
          </TabsList>

          <TabsContent value="users" className="mt-4 rounded-2xl border border-border bg-card">
            {users === null ? <Skeleton className="m-4 h-40" /> : (
              <Table><TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Username</TableHead><TableHead>Rating</TableHead><TableHead>Joined</TableHead></TableRow></TableHeader>
                <TableBody>{users.map((u) => <TableRow key={u.id}><TableCell>{u.display_name}</TableCell><TableCell>@{u.username}</TableCell><TableCell>{Number(u.average_rating ?? 0).toFixed(1)} ({u.review_count})</TableCell><TableCell>{new Date(u.created_at).toLocaleDateString()}</TableCell></TableRow>)}</TableBody>
              </Table>
            )}
          </TabsContent>

          <TabsContent value="tasks" className="mt-4 rounded-2xl border border-border bg-card">
            {tasks === null ? <Skeleton className="m-4 h-40" /> : (
              <Table><TableHeader><TableRow><TableHead>Title</TableHead><TableHead>Status</TableHead><TableHead>Price</TableHead><TableHead>Created</TableHead></TableRow></TableHeader>
                <TableBody>{tasks.map((t) => <TableRow key={t.id}><TableCell className="max-w-xs truncate">{t.title}</TableCell><TableCell className="capitalize">{t.status.replace(/_/g, " ")}</TableCell><TableCell>{formatPrice(Number(t.price), t.currency || "GHS")}</TableCell><TableCell>{new Date(t.created_at).toLocaleDateString()}</TableCell></TableRow>)}</TableBody>
              </Table>
            )}
          </TabsContent>

          <TabsContent value="blog" className="mt-4 grid gap-4 md:grid-cols-[1fr_360px]">
            <div className="rounded-2xl border border-border bg-card">
              {posts === null ? <Skeleton className="m-4 h-40" /> : (
                <Table><TableHeader><TableRow><TableHead>Title</TableHead><TableHead>Slug</TableHead><TableHead>Status</TableHead><TableHead></TableHead></TableRow></TableHeader>
                  <TableBody>{posts.map((p) => <TableRow key={p.id}>
                    <TableCell className="max-w-xs truncate">{p.title}</TableCell>
                    <TableCell className="text-muted-foreground">/{p.slug}</TableCell>
                    <TableCell>{p.published ? "Published" : "Draft"}</TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button size="sm" variant="outline" onClick={() => setEditing(p)}>Edit</Button>
                      <Button size="sm" variant="destructive" onClick={() => delPost(p.id)}>Delete</Button>
                    </TableCell>
                  </TableRow>)}</TableBody>
                </Table>
              )}
            </div>
            <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
              <h3 className="font-display text-lg font-bold">{editing.id ? "Edit post" : "New post"}</h3>
              <div><Label>Title</Label><Input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} /></div>
              <div><Label>Slug</Label><Input value={editing.slug} onChange={(e) => setEditing({ ...editing, slug: e.target.value })} placeholder="auto-generated" /></div>
              <div><Label>Excerpt</Label><Textarea rows={2} value={editing.excerpt ?? ""} onChange={(e) => setEditing({ ...editing, excerpt: e.target.value })} /></div>
              <div><Label>Cover URL</Label><Input value={editing.cover_url ?? ""} onChange={(e) => setEditing({ ...editing, cover_url: e.target.value })} /></div>
              <div><Label>Content</Label><Textarea rows={8} value={editing.content} onChange={(e) => setEditing({ ...editing, content: e.target.value })} /></div>
              <div className="flex items-center gap-2"><Switch checked={editing.published} onCheckedChange={(v) => setEditing({ ...editing, published: v })} /><Label>Published</Label></div>
              <div className="flex gap-2">
                <Button onClick={savePost} className="flex-1">{editing.id ? "Update" : "Create"}</Button>
                {editing.id && <Button variant="outline" onClick={() => setEditing({ slug: "", title: "", excerpt: "", content: "", cover_url: "", published: false })}>Clear</Button>}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="errors" className="mt-4 rounded-2xl border border-border bg-card">
            {errorLogs === null ? <Skeleton className="m-4 h-40" /> : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Source</TableHead>
                    <TableHead>Code</TableHead>
                    <TableHead>Message</TableHead>
                    <TableHead>Path</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {errorLogs.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="uppercase text-xs font-semibold">{e.source}</TableCell>
                      <TableCell className="text-xs font-mono">{e.errorCode || "ERR"}</TableCell>
                      <TableCell className="max-w-sm truncate text-xs">{e.message}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{e.httpMethod} {e.httpPath}</TableCell>
                      <TableCell className="text-xs">{e.resolved ? "Resolved" : "Open"}</TableCell>
                      <TableCell className="text-right">
                        {!e.resolved && (
                          <Button size="sm" variant="outline" onClick={() => resolveError(e.id)}>Resolve</Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
