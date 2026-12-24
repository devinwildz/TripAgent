
import Link from "next/link";
import { Compass } from "lucide-react";

export default function AuthLayout({ children, subtitle }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f5f6fa] px-4 py-10">
      <div className="w-full max-w-[440px]">

        <Link href="/" className="mb-8 flex items-center justify-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#17191f] text-white">
            <Compass size={21} />
          </div>
          <span className="auth-brand text-2xl font-bold text-[#24252c]">
            Triply
          </span>
        </Link>

        <div className="rounded-2xl border border-[#e9eaf0] bg-white p-6 shadow-sm sm:p-9">
          {children}
        </div>

        <p className="mt-6 text-center text-xs text-gray-400">
          {subtitle}
        </p>
      </div>
    </main>
  );
}
