"use client";

import { useCallback, useState } from "react";
import Sidebar from "@/components/Sidebar";
import DestinationPanel from "@/components/DestinationPanel";
import ChatWorkspace from "@/components/ChatWorkspace";
import { Menu } from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";

export default function PlannerPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userInitial, setUserInitial] = useState("");
  const [tripData, setTripData] = useState(null);
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [conversationRefreshKey, setConversationRefreshKey] = useState(0);
  const [activeView, setActiveView] = useState("chat");

  const handleUserLoaded = useCallback((user) => {
    setUserInitial(user?.email?.charAt(0).toUpperCase() || "");
  }, []);

  function handleSelectConversation(sessionId) {
    setTripData(null);
    setSelectedSessionId(sessionId);
    setActiveView("chat");
    setSidebarOpen(false);
  }

  function handleSessionChange(sessionId) {
    setSelectedSessionId(sessionId);

    if (sessionId) {
      setConversationRefreshKey((key) => key + 1);
    }
  }

  function handleDeleteConversation(sessionId) {
    if (selectedSessionId === sessionId) {
      setSelectedSessionId(null);
      setTripData(null);
    }

    setConversationRefreshKey((key) => key + 1);
  }

  return (
    <AuthGuard>
      <main className="flex h-dvh overflow-hidden bg-[#f5f6fa]">
        <Sidebar
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onSelectConversation={handleSelectConversation}
          onDeleteConversation={handleDeleteConversation}
          selectedSessionId={selectedSessionId}
          conversationRefreshKey={conversationRefreshKey}
          onUserLoaded={handleUserLoaded}
          activeView={activeView}
          onViewChange={setActiveView}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile header */}
          <div className="flex h-12 shrink-0 items-center gap-3 border-b border-[#e9eaf0] bg-white px-4 lg:hidden">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>

            <span className="text-sm font-semibold">Triply</span>
          </div>

          <div className="flex min-h-0 flex-1">
            <ChatWorkspace
              onTripPlan={setTripData}
              selectedSessionId={selectedSessionId}
              onSessionChange={handleSessionChange}
              userInitial={userInitial}
              activeView={activeView}
              onViewChange={setActiveView}
            />

            {activeView === "chat" && (
              <DestinationPanel tripData={tripData} />
            )}
          </div>
        </div>
      </main>
    </AuthGuard>
  );
}