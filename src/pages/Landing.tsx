import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  MapPin,
  Globe2,
  Star,
  ArrowRight,
  ShieldCheck,
  Wallet,
  Zap,
  CheckCircle2,
  Wrench,
  Sparkles,
  Search,
  MessageSquare,
  Lock,
  ThumbsUp,
  Clock,
  Briefcase
} from "lucide-react";
import { TASK_CATEGORIES } from "@/lib/format";
import { useAuth } from "@/store/auth";
import { DEMO_USER, DEMO_PROFILE } from "@/lib/mockData";

export default function Landing() {
  const nav = useNavigate();
  const { setSession, setProfile, setIsAdmin, setLoading } = useAuth();
  const [activeWorkflow, setActiveWorkflow] = useState<"client" | "worker">("client");

  const enterDemo = () => {
    localStorage.setItem("wink_demo_session", "true");
    setSession({ user: DEMO_USER, access_token: "demo-token" } as any);
    setProfile(DEMO_PROFILE);
    setIsAdmin(true);
    setLoading(false);
    nav("/dashboard");
  };

  const tradeHighlights = [
    {
      title: "Diagnose & wire 3.5kVA inverter system",
      category: "Handyman & Electrical",
      type: "physical",
      location: "East Legon",
      price: "GH₵450",
      rating: 4.9,
      poster: "Ama S.",
      status: "3 offers submitted",
    },
    {
      title: "Design brand identity kit & vector logo",
      category: "Design & Creative",
      type: "digital",
      location: "Remote",
      price: "GH₵850",
      rating: 5.0,
      poster: "Kwesi B.",
      status: "Escrow locked",
    },
    {
      title: "Emergency drain pipe repair & valve replacement",
      category: "Plumbing",
      type: "physical",
      location: "Airport Residential",
      price: "GH₵220",
      rating: 4.8,
      poster: "Nana Y.",
      status: "Active request",
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Navigation */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto w-full flex h-16 items-center justify-between px-6 sm:px-10 lg:px-12">
          <Link to="/" className="flex items-center gap-2.5 transition-opacity hover:opacity-90">
            <img src="/logo.svg" alt="Wink logo" className="h-8 w-8" />
            <span className="font-display text-xl font-bold tracking-tight">Wink</span>
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-medium md:flex">
            <Link to="/tasks" className="text-muted-foreground transition-colors hover:text-foreground">
              Browse Tasks
            </Link>
            <a href="#how" className="text-muted-foreground transition-colors hover:text-foreground">
              How It Works
            </a>
            <Link to="/blog" className="text-muted-foreground transition-colors hover:text-foreground">
              Blog
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={enterDemo}
              className="border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 transition-colors"
            >
              <Sparkles className="mr-1.5 h-3.5 w-3.5 text-primary" />
              Demo Mode
            </Button>
            <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
              <Link to="/auth/sign-in">Sign in</Link>
            </Button>
            <Button size="sm" asChild className="shadow-sm">
              <Link to="/auth/sign-up">Post a Task</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-hero border-b border-border/60">
        <div className="max-w-6xl mx-auto w-full px-6 sm:px-10 lg:px-12 py-16 sm:py-20 lg:py-24">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            {/* Left Column: Heading and Value Prop */}
            <div className="lg:col-span-7">
              <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl text-foreground leading-[1.1]">
                Tasks, done in a wink.
              </h1>
              <p className="mt-5 max-w-xl text-base sm:text-lg text-muted-foreground leading-relaxed">
                From local skilled trades to digital specialists. Post a task, agree on terms, and release payment only when the job is done right.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Button size="lg" asChild className="shadow-elegant text-base font-semibold px-6">
                  <Link to="/auth/sign-up">
                    Post a task
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild className="text-base font-semibold px-6 bg-card">
                  <Link to="/tasks">
                    <Search className="mr-2 h-4 w-4 text-muted-foreground" />
                    Browse open tasks
                  </Link>
                </Button>
              </div>

              {/* Trust Indicators */}
              <div className="mt-10 grid grid-cols-2 gap-4 pt-8 border-t border-border/80 sm:grid-cols-3">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-foreground">Paystack Escrow</div>
                    <div className="text-xs text-muted-foreground">Safe until sign-off</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-foreground">Verified Profiles</div>
                    <div className="text-xs text-muted-foreground">Identity & reviews checked</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Zap className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-foreground">Direct Matching</div>
                    <div className="text-xs text-muted-foreground">Chat & agree in real time</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: High Craft Live Showcase */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-border/80 bg-card p-6 shadow-floating">
                <div className="flex items-center justify-between pb-4 border-b border-border/70">
                  <div className="flex items-center gap-2">
                    <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Live Marketplace Activity
                    </span>
                  </div>
                  <span className="text-xs font-medium text-primary">Updated live</span>
                </div>

                <div className="mt-4 space-y-3.5">
                  {tradeHighlights.map((job, idx) => (
                    <div
                      key={idx}
                      className="group rounded-2xl border border-border bg-background p-4 transition-all duration-200 hover:border-primary/40 hover:shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-primary">{job.category}</span>
                            <span className="text-muted-foreground">·</span>
                            <span className="inline-flex items-center gap-1 text-muted-foreground">
                              {job.type === "physical" ? (
                                <>
                                  <MapPin className="h-3 w-3 text-primary" />
                                  {job.location}
                                </>
                              ) : (
                                <>
                                  <Globe2 className="h-3 w-3 text-accent" />
                                  {job.location}
                                </>
                              )}
                            </span>
                          </div>
                          <h4 className="mt-1.5 font-display text-sm font-bold text-foreground group-hover:text-primary transition-colors">
                            {job.title}
                          </h4>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-display text-base font-bold text-foreground">{job.price}</div>
                          <div className="text-[10px] text-muted-foreground font-medium">{job.status}</div>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between pt-2.5 border-t border-border/60 text-xs">
                        <span className="text-muted-foreground">Posted by <strong className="font-medium text-foreground">{job.poster}</strong></span>
                        <span className="flex items-center gap-1 font-semibold text-foreground">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                          {job.rating}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 rounded-xl bg-secondary/60 p-3.5 text-center">
                  <p className="text-xs text-muted-foreground font-medium">
                    Looking for a specialist or ready to take on work?
                  </p>
                  <div className="mt-2.5 flex items-center justify-center gap-2">
                    <Button size="sm" variant="default" asChild className="text-xs h-8">
                      <Link to="/tasks/new">Post a listing</Link>
                    </Button>
                    <Button size="sm" variant="ghost" asChild className="text-xs h-8">
                      <Link to="/tasks">View all tasks</Link>
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Categories Section */}
      <section className="py-16 sm:py-20 border-b border-border bg-card">
        <div className="max-w-6xl mx-auto w-full px-6 sm:px-10 lg:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl text-foreground">
                Specialized trades & services
              </h2>
              <p className="mt-2.5 text-sm sm:text-base text-muted-foreground leading-relaxed">
                Connect with verified local technicians for physical projects or collaborate with digital specialists worldwide.
              </p>
            </div>
            <Button variant="outline" asChild className="shrink-0 bg-background">
              <Link to="/tasks">
                Explore all categories
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
            {TASK_CATEGORIES.map((cat) => (
              <Link
                key={cat.id}
                to={`/tasks?category=${cat.id}`}
                className="group flex flex-col justify-between rounded-2xl border border-border bg-background p-5 transition-all duration-200 hover:-translate-y-1 hover:border-primary/50 hover:shadow-elegant"
              >
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    <Wrench className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-foreground">
                    {cat.label}
                  </h3>
                </div>
                <div className="mt-6 flex items-center justify-between text-xs font-medium text-muted-foreground group-hover:text-primary">
                  <span>Browse tasks</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* How Wink Works: Dual Track */}
      <section id="how" className="py-16 sm:py-24 bg-background border-b border-border">
        <div className="max-w-6xl mx-auto w-full px-6 sm:px-10 lg:px-12">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl text-foreground">
              How Wink works
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-muted-foreground leading-relaxed">
              Simple, safe, and transparent whether you are hiring trusted hands or getting paid for your skills.
            </p>

            <div className="mt-8 inline-flex rounded-xl border border-border bg-secondary p-1">
              <button
                type="button"
                onClick={() => setActiveWorkflow("client")}
                className={`rounded-lg px-5 py-2 text-sm font-semibold transition-all ${
                  activeWorkflow === "client"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                For Clients
              </button>
              <button
                type="button"
                onClick={() => setActiveWorkflow("worker")}
                className={`rounded-lg px-5 py-2 text-sm font-semibold transition-all ${
                  activeWorkflow === "worker"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                For Workers & Pros
              </button>
            </div>
          </div>

          <div className="mt-12 max-w-4xl mx-auto">
            {activeWorkflow === "client" ? (
              <div className="grid gap-6 md:grid-cols-3">
                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground font-display text-base font-bold">
                    1
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-foreground">Define your task</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                    Set your requirements, location, and budget. Funds enter secure escrow only when you approve an offer.
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground font-display text-base font-bold">
                    2
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-foreground">Review verified offers</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                    Compare verified profiles and ratings. Clarify scope in direct chat and accept the right specialist.
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground font-display text-base font-bold">
                    3
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-foreground">Release on completion</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                    Once the task is completed to your agreed standards, sign off with one tap to release payment.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-3">
                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white font-display text-base font-bold">
                    1
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-foreground">Find local & remote work</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                    Browse open listings filtered by your trade, physical radius, or remote digital scope with verified budgets.
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white font-display text-base font-bold">
                    2
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-foreground">Quote & chat directly</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                    Submit competitive quotes, message clients directly, and agree on details before you begin.
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white font-display text-base font-bold">
                    3
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-foreground">Guaranteed payout</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                    Client funds are locked in escrow before you start. Get paid immediately upon project sign-off.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Escrow & Guarantees Deep Dive */}
      <section id="guarantees" className="py-16 sm:py-20 bg-secondary/30 border-b border-border">
        <div className="max-w-6xl mx-auto w-full px-6 sm:px-10 lg:px-12">
          <div className="max-w-2xl mx-auto text-center">
            <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl text-foreground">
              Protected payments. Zero guesswork.
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-muted-foreground leading-relaxed">
              Built from the ground up to protect both parties on every task.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-7 shadow-xs">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Lock className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-base font-bold text-foreground">Paystack Escrow Protection</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                Money is safely locked in escrow before work begins. Clients never risk upfront loss, and workers never perform unbacked jobs.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-7 shadow-xs">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <ThumbsUp className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-base font-bold text-foreground">Two-Way Verified Ratings</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                Authentic ratings and feedback after every completed task build transparent reputations for skilled specialists.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-7 shadow-xs">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <MessageSquare className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-base font-bold text-foreground">Direct In-App Chat</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                All agreements, specifications, updates, and photos stay in built-in messaging for clear scope tracking.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Dual CTA Conversion Section */}
      <section className="py-16 sm:py-24 bg-background">
        <div className="max-w-6xl mx-auto w-full px-6 sm:px-10 lg:px-12">
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="rounded-3xl border border-border bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-7 sm:p-10 flex flex-col justify-between">
              <div>
                <h3 className="font-display text-2xl font-bold sm:text-3xl text-foreground">
                  Need a pro today?
                </h3>
                <p className="mt-2.5 text-sm sm:text-base text-muted-foreground leading-relaxed">
                  Post your task in minutes, set your budget, and receive offers from vetted local trades and digital specialists.
                </p>
              </div>
              <div className="mt-6">
                <Button size="lg" asChild className="shadow-elegant font-semibold">
                  <Link to="/tasks/new">
                    Post a task now
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>

            <div className="rounded-3xl border border-border bg-gradient-to-br from-secondary via-background to-transparent p-7 sm:p-10 flex flex-col justify-between">
              <div>
                <h3 className="font-display text-2xl font-bold sm:text-3xl text-foreground">
                  Ready to earn?
                </h3>
                <p className="mt-2.5 text-sm sm:text-base text-muted-foreground leading-relaxed">
                  Browse open listings, submit quotes, and work with confidence backed by guaranteed escrow.
                </p>
              </div>
              <div className="mt-6">
                <Button size="lg" variant="outline" asChild className="font-semibold bg-card">
                  <Link to="/tasks">
                    Browse open tasks
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-border bg-card">
        <div className="max-w-6xl mx-auto w-full px-6 sm:px-10 lg:px-12 py-12">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3">
              <img src="/logo.svg" alt="Wink logo" className="h-7 w-7" />
              <div>
                <span className="font-display text-lg font-bold tracking-tight text-foreground">Wink</span>
                <span className="ml-2 text-xs text-muted-foreground">Tasks, done in a wink.</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-6 text-sm text-muted-foreground">
              <Link to="/tasks" className="transition-colors hover:text-foreground">Browse Tasks</Link>
              <Link to="/tasks/new" className="transition-colors hover:text-foreground">Post a Task</Link>
              <Link to="/blog" className="transition-colors hover:text-foreground">Blog</Link>
              <Link to="/sitemap" className="transition-colors hover:text-foreground">Sitemap</Link>
              <Link to="/auth/sign-in" className="transition-colors hover:text-foreground">Sign In</Link>
            </div>
          </div>

          <div className="mt-8 border-t border-border/60 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
            <div>© {new Date().getFullYear()} Wink. All rights reserved. Secure escrow powered by Paystack.</div>
            <div className="flex gap-4">
              <span className="hover:text-foreground cursor-pointer">Privacy Policy</span>
              <span className="hover:text-foreground cursor-pointer">Terms of Service</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}