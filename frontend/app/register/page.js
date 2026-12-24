
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail, Lock, UserPlus, ArrowRight, Eye, EyeOff } from "lucide-react";
import AuthLayout from "@/components/auth/AuthLayout";
import AuthGuard from "@/components/auth/AuthGuard";
import { toast } from "sonner";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export default function RegisterPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleRegister(event) {
    event.preventDefault();

    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
          (typeof data.detail === "string"
            ? data.detail
            : "Unable to create account.")
        );
      }

      toast.success("Account created successfully.");
      router.push("/login");
    } catch (err) {
      toast.error(err.message || "Unable to create account.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthGuard guestOnly>
      <AuthLayout subtitle="Create an account and start exploring.">
      <div className="mb-7 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f4edff] text-[#9855e8]">
          <UserPlus size={22} />
        </div>

        <h1 className="text-2xl font-bold text-[#292a31]">
          Create your account
        </h1>

        <p className="mt-2 text-sm text-gray-400">
          Join Triply and plan your next adventure.
        </p>
      </div>

      <form onSubmit={handleRegister} className="space-y-5">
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
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a password"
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
          <p className="mt-1.5 text-[11px] text-gray-400">
            Use 8–128 characters with uppercase, lowercase, and a number.
          </p>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-[#454650]">
            Confirm password
          </label>

          <div className="flex items-center gap-3 rounded-xl border border-[#e6e6ec] px-3.5 focus-within:border-[#9855e8]">
            <Lock size={17} className="text-gray-400" />
            <input
              type={showConfirmPassword ? "text" : "password"}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm your password"
              className="h-12 w-full bg-transparent text-sm outline-none autofill:bg-white autofill:text-[#292a31] autofill:shadow-[inset_0_0_0_1000px_white]"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((visible) => !visible)}
              aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
              aria-pressed={showConfirmPassword}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-2 focus-visible:outline-[#9855e8]"
            >
              {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#9855e8] text-sm font-semibold text-white transition hover:bg-[#8544d4] disabled:opacity-60"
        >
          {loading ? "Creating account..." : "Create account"}
          {!loading && <ArrowRight size={16} />}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-gray-500">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-[#9250df]">
          Sign in
        </Link>
      </p>
      </AuthLayout>
    </AuthGuard>
  );
}
