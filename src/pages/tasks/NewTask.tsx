import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { PageHeader } from "@/components/wink/PageHeader";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { TASK_CATEGORIES } from "@/lib/format";
import { toast } from "sonner";
import { Loader2, MapPin, Globe2, ShieldCheck } from "lucide-react";

const schema = z.object({
  title: z.string().min(5, "Title must be at least 5 characters").max(120, "Title is too long"),
  description: z.string().min(20, "Please provide more details on the scope of work (minimum 20 characters)"),
  category: z.string().min(1, "Please select a category"),
  type: z.enum(["physical", "digital"]),
  currency: z.enum(["GHS", "USD"]),
  price: z.coerce.number().min(1, "Minimum budget is 1"),
  location_label: z.string().optional(),
  radius_km: z.coerce.number().min(0.5).max(50).optional(),
});
type FormVals = z.infer<typeof schema>;

export default function NewTask() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [loading, setLoading] = useState(false);
  const form = useForm<FormVals>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: "",
      description: "",
      category: "handyman",
      type: "physical",
      currency: "GHS",
      price: 250,
      radius_km: 10,
      location_label: "",
    },
  });
  const type = form.watch("type");
  const currency = form.watch("currency");

  const onSubmit = async (vals: FormVals) => {
    if (!user) return;
    setLoading(true);
    try {
      const created = await api.post<{ id: string }>("/tasks", {
        title: vals.title,
        description: vals.description,
        category: vals.category,
        type: vals.type,
        currency: vals.currency,
        price: vals.price,
        locationLabel: vals.type === "physical" ? vals.location_label || null : null,
        radiusKm: vals.type === "physical" ? vals.radius_km ?? 10 : null,
      });
      toast.success("Task published successfully");
      nav(`/tasks/${created.id}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to publish task");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Post a new task"
        subtitle="Specify the scope of work, set your budget, and start receiving bids from verified pros."
      />
      <div className="mx-auto max-w-2xl px-4 pb-20 md:px-8">
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-7 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8"
          >
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-sm font-semibold">Job Format</FormLabel>
                  <FormControl>
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      className="grid gap-3 sm:grid-cols-2"
                    >
                      {[
                        {
                          v: "physical",
                          t: "On-Site & Physical",
                          d: "Local trades, repairs, delivery, or field jobs",
                          icon: MapPin,
                        },
                        {
                          v: "digital",
                          t: "Remote Digital",
                          d: "Design, development, writing, or online services",
                          icon: Globe2,
                        },
                      ].map((o) => (
                        <Label
                          key={o.v}
                          htmlFor={o.v}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-all ${
                            field.value === o.v
                              ? "border-primary bg-primary/5 shadow-xs"
                              : "border-border hover:bg-muted/40"
                          }`}
                        >
                          <RadioGroupItem id={o.v} value={o.v} className="mt-1" />
                          <div className="flex-1">
                            <div className="flex items-center gap-1.5 font-semibold text-foreground">
                              <o.icon className="h-4 w-4 text-primary shrink-0" />
                              {o.t}
                            </div>
                            <div className="mt-1 text-xs text-muted-foreground leading-normal">{o.d}</div>
                          </div>
                        </Label>
                      ))}
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-sm font-semibold">Job Title</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={
                        type === "physical"
                          ? "e.g. Diagnose & wire inverter distribution board"
                          : "e.g. Design responsive UI landing page in Figma"
                      }
                      className="bg-background"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription className="text-xs">
                    Keep it clear and specific so qualified specialists recognize the job immediately.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-5 sm:grid-cols-3">
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-sm font-semibold">Category</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="bg-background">
                          <SelectValue placeholder="Select a category" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {TASK_CATEGORIES.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="currency"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-sm font-semibold">Currency</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="bg-background">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="GHS">GHS (GH₵)</SelectItem>
                        <SelectItem value="USD">USD ($)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-sm font-semibold">Target Budget ({currency})</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        step={5}
                        className="bg-background font-semibold"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {type === "physical" && (
              <div className="grid gap-5 sm:grid-cols-2 animate-fade-in">
                <FormField
                  control={form.control}
                  name="location_label"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm font-semibold">Location / Area</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g. Airport Residential, East Legon, Central"
                          className="bg-background"
                          {...field}
                        />
                      </FormControl>
                      <FormDescription className="text-xs">Neighborhood or general landmark</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="radius_km"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm font-semibold">Visibility Radius (km)</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          step={1}
                          min={1}
                          max={50}
                          className="bg-background"
                          {...field}
                        />
                      </FormControl>
                      <FormDescription className="text-xs">Nearby pros within this range are alerted</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            )}

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-sm font-semibold">Scope of Work & Deliverables</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={5}
                      placeholder="Detail the exact deliverables, required tools or materials, site conditions, deadline, and what satisfactory completion looks like..."
                      className="bg-background leading-relaxed"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs text-foreground/90">
              <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold text-foreground">Zero Risk Guarantee:</strong> Posting is free. Once you accept a specialist's bid, funds are locked in secure Paystack escrow. Payment is released to the worker only after you approve the finished job (or 72 hours after submission if undisputed).
              </div>
            </div>

            <Button type="submit" size="lg" disabled={loading} className="w-full font-semibold shadow-sm text-base h-11">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Publish Task Listing
            </Button>
          </form>
        </Form>
      </div>
    </div>
  );
}
