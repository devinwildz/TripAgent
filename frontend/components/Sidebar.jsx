"use client";
import { LogOut, Moon, Sun, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Compass,
  MessageSquare,
  Heart,
  Info,
  PanelLeftClose,
  ChevronDown,
  Sparkles,
} from "lucide-react";

const navigation = [
  { label: "AI Chat", icon: MessageSquare, view: "chat" },
  { label: "Saved", icon: Heart, view: "saved" },
  
];

export default function Sidebar({
  isOpen,
  onClose,
  onSelectConversation,
  onDeleteConversation,
  selectedSessionId,
  conversationRefreshKey,
  onUserLoaded,
  activeView = "chat",
  onViewChange,
}) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [deletingSessionId, setDeletingSessionId] = useState(null);
  const [darkMode, setDarkMode] = useState(
    () =>
      typeof window !== "undefined" &&
      localStorage.getItem("theme") === "dark",
  );

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? "dark" : "light";
  }, [darkMode]);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const token = localStorage.getItem("access_token");

        if (!token) return;

        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/auth/me`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

        if (!response.ok) return;

        const data = await response.json();
        setUser(data);
        onUserLoaded?.(data);
      } catch (error) {
        console.error("Failed to fetch user:", error);
      }
    };

    fetchUser();
  }, [onUserLoaded]);

  useEffect(() => {
    const fetchConversations = async () => {
      try {
        const token = localStorage.getItem("access_token");

        if (!token) return;

        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/sessions`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

        if (!response.ok) return;

        setConversations(await response.json());
      } catch (error) {
        console.error("Failed to fetch conversations:", error);
      }
    };

    fetchConversations();
  }, [conversationRefreshKey]);

  async function handleDeleteConversation(sessionId) {
    const token = localStorage.getItem("access_token");

    if (!token) {
      toast.error("Please sign in again to delete this chat.");
      return;
    }

    setDeletingSessionId(sessionId);

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/sessions/${sessionId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          errorData.detail || "Unable to delete this chat. Please try again.",
        );
      }

      setConversations((items) =>
        items.filter((item) => item.session_id !== sessionId),
      );
      onDeleteConversation?.(sessionId);
    } catch (error) {
      console.error("Failed to delete conversation:", error);
      toast.error(error.message || "Unable to delete this chat.");
    } finally {
      setDeletingSessionId(null);
    }
  }

  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
        />
      )}

      <aside
        className={`
          fixed inset-y-0 left-0 z-50 flex w-[245px]
          flex-col border-r border-[#e9eaf0] bg-white
          transition-transform duration-300
          lg:static lg:translate-x-0
          ${isOpen ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        {/* Logo */}
        <div className="flex h-[65px] shrink-0 items-center justify-between border-b border-[#f0f0f3] px-5">
          <Link
            href="/"
            aria-label="Triply home"
            className="flex items-center gap-2.5"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#17191f] text-white">
              <Compass size={20} />
            </div>
            <span className="sidebar-brand text-[19px] font-bold tracking-tight text-[#24252c]">
              Triply
            </span>
          </Link>

          <button
            onClick={onClose}
            className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 lg:hidden"
            aria-label="Close sidebar"
          >
            <PanelLeftClose size={18} />
          </button>
        </div>

        {/* Scrollable navigation */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 custom-scrollbar">
          {/* Main navigation */}
          <div className="mt-6">
            <p className="mb-3 px-3 text-[10px] font-bold tracking-[1.8px] text-gray-400">
              EXPLORE
            </p>

            <nav className="space-y-1">
              {navigation.map((item) => {
                const Icon = item.icon;

                return (
                  <button
                    key={item.label}
                    onClick={() => {
                      if (item.view) onViewChange?.(item.view);
                      onClose();
                    }}
                    className={`
              relative flex w-full items-center gap-3
              rounded-lg px-3 py-2.5 text-sm transition
              ${
                  item.view === activeView
                  ? "bg-[#f4edff] font-semibold text-[#9250df]"
                  : "text-[#666b76] hover:bg-[#f7f7f9] hover:text-[#24252c]"
              }
            `}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>

                    {item.view === activeView && (
                      <span className="absolute right-[-12px] top-1/2 h-7 w-[3px] -translate-y-1/2 rounded-l-full bg-[#9850df]" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="mt-8">
            <p className="mb-3 px-3 text-[10px] font-bold tracking-[1.8px] text-gray-400">
              RECENT TRIPS
            </p>

            <div className="space-y-1">
              {conversations.map((conversation) => (
                <div
                  key={conversation.session_id}
                  className={`group flex w-full items-center rounded-lg text-sm transition ${
                    selectedSessionId === conversation.session_id
                      ? "bg-[#f4edff] font-semibold text-[#9250df]"
                      : "text-[#666b76] hover:bg-[#f7f7f9] hover:text-[#24252c]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onSelectConversation(conversation.session_id)
                    }
                    className="min-w-0 flex-1 truncate px-3 py-2 text-left"
                  >
                    {conversation.title}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${conversation.title}`}
                    title="Delete chat"
                    disabled={deletingSessionId === conversation.session_id}
                    onClick={() => {
                      toast(`Delete "${conversation.title}"?`, {
                        description: "This action cannot be undone.",
                        action: {
                          label: "Delete",
                          onClick: () =>
                            handleDeleteConversation(conversation.session_id),
                        },
                        cancel: { label: "Cancel" },
                        duration: 10000,
                      });
                    }}
                    className="mr-1 rounded-md p-1.5 text-gray-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-red-500 group-hover:opacity-100 disabled:cursor-wait disabled:opacity-50"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}

              {conversations.length === 0 && (
                <p className="px-3 py-2 text-xs text-gray-400">
                  No saved trips yet.
                </p>
              )}
            </div>
          </div>

        </div>

        {/* User profile */}
        <div className="border-t border-[#eeeeF2] p-4">
          <button
            type="button"
            className="flex w-full items-center gap-3 text-left"
            aria-expanded={accountMenuOpen}
            aria-controls="account-menu"
            onClick={() => setAccountMenuOpen((open) => !open)}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e8ddff] text-sm font-bold text-[#7543bb]">
              {user?.email ? user.email.charAt(0).toUpperCase() : "U"}
            </div>

            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold text-[#292a32]">
                {user?.email || "Your Account"}
              </span>

              <span className="text-xs text-gray-400">Free Plan</span>
            </div>

            <ChevronDown size={16} className={`text-gray-400 transition-transform ${accountMenuOpen ? "rotate-180" : ""}`} />
          </button>
          {accountMenuOpen && (
            <div id="account-menu" className="mt-2 border-t border-[#f0f0f3] pt-2">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const enabled = !darkMode;
                  setDarkMode(enabled);
                  localStorage.setItem("theme", enabled ? "dark" : "light");
                  document.documentElement.dataset.theme = enabled
                    ? "dark"
                    : "light";
                }}
                className="mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-[#666b76] transition hover:bg-gray-100"
              >
                {darkMode ? <Sun size={16} /> : <Moon size={16} />}
                {darkMode ? "Light mode" : "Dark mode"}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={async () => {
                  const token = localStorage.getItem("access_token");

                  if (token) {
                    await fetch(
                      `${process.env.NEXT_PUBLIC_API_URL}/auth/logout`,
                      {
                        method: "POST",
                        headers: {
                          Authorization: `Bearer ${token}`,
                        },
                      },
                    ).catch((error) => {
                      console.error("Logout failed:", error);
                      toast.error("Logout could not be completed.");
                    });
                  }

                  localStorage.removeItem("access_token");
                  router.replace("/login");
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-red-500 transition hover:bg-red-50"
              >
                <LogOut size={16} />
                Logout
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
