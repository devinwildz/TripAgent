
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Compass } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export default function AuthGuard({ children, guestOnly = false }) {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    let active = true;

    async function verifyUser() {
      const token = localStorage.getItem("access_token");

      if (!token) {
        if (guestOnly) {
          if (active) setChecking(false);
        } else {
          router.replace("/login");
        }
        return;
      }

      try {
        const response = await fetch(`${API_URL}/auth/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.ok) {
          if (guestOnly) {
            router.replace("/planner");
          } else if (active) {
            setAuthenticated(true);
            setChecking(false);
          }
          return;
        }

        if (response.status === 401) {
          localStorage.removeItem("access_token");
        }

        if (guestOnly) {
          if (active) setChecking(false);
        } else {
          router.replace("/login");
        }
      } catch (error) {
        console.error("Authentication check failed:", error);

        if (active) {
          setChecking(false);
          if (!guestOnly) router.replace("/login");
        }
      }
    }

    verifyUser();

    return () => {
      active = false;
    };
  }, [guestOnly, router]);

  if (checking || (!guestOnly && !authenticated)) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f5f6fa]">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#17191f] text-white">
            <Compass size={23} />
          </div>

          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#9855e8] border-t-transparent" />

          <p className="text-xs text-gray-400">
            Checking your account...
          </p>
        </div>
      </div>
    );
  }

  return children;
}
