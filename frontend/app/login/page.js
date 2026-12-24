
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail, Lock, ArrowRight, Eye, EyeOff } from "lucide-react";
import AuthLayout from "@/components/auth/AuthLayout";
import AuthGuard from "@/components/auth/AuthGuard";
import { toast } from "sonner";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleLogin(event) {
    event.preventDefault();
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || data.detail || "Login failed.");
      }

      localStorage.setItem("access_token", data.access_token);

      router.replace("/planner");
    } catch (err) {
      toast.error(err.message || "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthGuard guestOnly>
      <AuthLayout subtitle="Your next adventure starts here.">
      <div className="mb-7 text-center">
        <h1 className="text-2xl font-bold text-[#292a31]">
          Welcome back
        </h1>
        <p className="mt-2 text-sm text-gray-400">
          Sign in to continue planning your trips.
        </p>
      </div>

      <form onSubmit={handleLogin} className="space-y-5">
        <div>
          <label className="mb-2 block text-sm font-medium text-[#454650]">
            Email address
          </label>

          <div className="flex items-center gap-3 rounded-xl border border-[#e6e6ec] px-3.5 focus-within:border-[#9855e8]">
            <Mail size={17} className="text-gray-400" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-12 w-full bg-transparent text-sm outline-none autofill:bg-white autofill:text-[#292a31] autofill:shadow-[inset_0_0_0_1000px_white]"
            />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-[#454650]">
            Password
          </label>

          <div className="flex items-center gap-3 rounded-xl border border-[#e6e6ec] px-3.5 focus-within:border-[#9855e8]">
            <Lock size={17} className="text-gray-400" />
            <input
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="h-12 w-full bg-transparent text-sm outline-none autofill:bg-white autofill:text-[#292a31] autofill:shadow-[inset_0_0_0_1000px_white]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-2 focus-visible:outline-[#9855e8]"
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#9855e8] text-sm font-semibold text-white transition hover:bg-[#8544d4] disabled:opacity-60"
        >
          {loading ? "Signing in..." : "Sign in"}
          {!loading && <ArrowRight size={16} />}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-gray-500">
        Don&apos;t have an account?{" "}
        <Link href="/register" className="font-semibold text-[#9250df]">
          Create account
        </Link>
      </p>
      </AuthLayout>
    </AuthGuard>
  );
}
