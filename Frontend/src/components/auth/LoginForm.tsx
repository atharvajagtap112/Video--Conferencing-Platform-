import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";

const inputCls =
  "border-white/10 bg-white/[0.03] focus-visible:ring-violet-500/60 focus-visible:ring-offset-transparent";

const errorRing = "border-red-500/60 focus-visible:ring-red-500/60";

export function LoginForm() {
  const { login, isLoading } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({
    email: "",
    password: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email.trim() || !form.password.trim()) return;
    setErrors({});
    const result = await login(form);
    if (!result.ok) {
      setErrors({ [result.field ?? "form"]: result.message });
    }
  };

  const updateField = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    // Clear the error for a field as soon as the user edits it.
    setErrors((prev) => {
      if (!prev[field] && !prev.form) return prev;
      const next = { ...prev };
      delete next[field];
      delete next.form;
      return next;
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
    >
      <Card
        className="w-full max-w-md mx-auto border-white/10 bg-white/[0.03] backdrop-blur-xl"
        style={{ boxShadow: "0 30px 70px -36px rgba(91,75,229,0.5)" }}
      >
        <CardHeader className="space-y-1.5 text-center">
          <CardTitle className="ms-display text-2xl font-bold tracking-[-0.02em]">
            Welcome back
          </CardTitle>
          <CardDescription>
            Sign in to pick up where your meetings left off
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {/* Email */}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={(e) => updateField("email", e.target.value)}
                autoComplete="email"
                aria-invalid={!!errors.email}
                required
                disabled={isLoading}
                className={`${inputCls} ${errors.email ? errorRing : ""}`}
              />
              {errors.email && (
                <p className="text-xs text-red-400">{errors.email}</p>
              )}
            </div>

            {/* Password */}
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => updateField("password", e.target.value)}
                  autoComplete="current-password"
                  aria-invalid={!!errors.password}
                  required
                  disabled={isLoading}
                  className={`pr-10 ${inputCls} ${errors.password ? errorRing : ""}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs text-red-400">{errors.password}</p>
              )}
            </div>

            {errors.form && (
              <p className="text-sm text-red-400 text-center">{errors.form}</p>
            )}
          </CardContent>

          <CardFooter className="flex flex-col gap-4">
            <Button
              type="submit"
              size="lg"
              disabled={isLoading || !form.email.trim() || !form.password.trim()}
              className="w-full border-0 text-white transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 focus-visible:ring-2 focus-visible:ring-violet-400/70 disabled:translate-y-0 disabled:opacity-60"
              style={{
                background: "linear-gradient(180deg, #6d5cf0, #4f3fd6)",
                boxShadow:
                  "0 1px 0 0 rgba(255,255,255,0.18) inset, 0 12px 30px -12px rgba(91,75,229,0.7)",
              }}
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              {isLoading ? "Signing in…" : "Sign in"}
            </Button>

            <p className="text-sm text-muted-foreground text-center">
              Don&apos;t have an account?{" "}
              <Link
                to="/signup"
                className="font-medium text-violet-300 underline-offset-4 hover:underline"
              >
                Create one
              </Link>
            </p>
          </CardFooter>
        </form>
      </Card>
    </motion.div>
  );
}