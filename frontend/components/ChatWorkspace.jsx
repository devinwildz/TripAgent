"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Bot,
  ArrowUp,
  Search,
  Heart,
  MessageSquare,
  Copy,
  Plus,
} from "lucide-react";

function formatValue(value) {
  if (value === null || value === undefined) return "Not specified";

  if (Array.isArray(value)) {
    if (!value.length) return "Not specified";
    return value
      .map((item) => {
        if (item && typeof item === "object") {
          return `- ${Object.entries(item)
            .map(
              ([key, val]) => `${key.replace(/_/g, " ")}: ${formatValue(val)}`,
            )
            .join(" · ")}`;
        }
        return `- ${String(item)}`;
      })
      .join("\n");
  }

  if (typeof value === "object") {
    return Object.entries(value)
      .map(([key, val]) => {
        const label = key
          .replace(/_/g, " ")
          .replace(/\b\w/g, (char) => char.toUpperCase());
        return `- **${label}:** ${formatValue(val)}`;
      })
      .join("\n");
  }

  return String(value);
}

export function formatStoredUserMessage(message) {
  const marker = "LATEST USER MESSAGE:";
  const markerIndex = message.indexOf(marker);

  if (markerIndex === -1) return message;

  const content = message.slice(markerIndex + marker.length);
  const instructionsIndex = content.indexOf("\n\nInstructions:");

  return (
    instructionsIndex === -1
      ? content
      : content.slice(0, instructionsIndex)
  ).trim();
}

export function sanitizeAssistantResponse(message) {
  const marker = "<<<TRIP_JSON>>>";
  const markerIndex = message.indexOf(marker);

  if (markerIndex === -1) {
    return message;
  }

  return message.slice(0, markerIndex).trim();
}

export function formatTripResponse(rawText) {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

  let data;

  try {
    data = JSON.parse(cleaned);
  } catch {
    return rawText;
  }

  if (data.status === "needs_clarification") {
    return (
      data.clarification_question ||
      "I need a little more information to plan your trip."
    );
  }

  const plan = data.trip_plan;

  if (!plan || typeof plan !== "object") {
    return formatValue(data);
  }

  const sections = Object.entries(plan).map(([key, value]) => {
    const heading = key
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());

    return `## ${heading}\n${formatValue(value)}`;
  });

  return sections.join("\n\n") || "Your trip plan is ready.";
}

function renderAssistantContent(content) {
  return content.split("\n").map((line, index) => {
    const trimmed = line.trim();

    if (!trimmed) return <div key={index} className="h-2" />;

    if (trimmed.startsWith("## ")) {
      return (
        <h3
          key={index}
          className="mb-2 mt-4 text-base font-semibold text-[#292a31] first:mt-0"
        >
          {trimmed.slice(3)}
        </h3>
      );
    }

    if (trimmed.startsWith("### ")) {
      return (
        <h4
          key={index}
          className="mb-1 mt-3 text-sm font-semibold text-[#383943]"
        >
          {trimmed.slice(4)}
        </h4>
      );
    }

    if (trimmed.startsWith("- ")) {
      return (
        <div
          key={index}
          className="flex gap-2 py-0.5 text-sm leading-6 text-[#555965]"
        >
          <span className="text-[#9855e8]">•</span>
          <span>{trimmed.slice(2).replace(/\*\*/g, "")}</span>
        </div>
      );
    }

    return (
      <p key={index} className="text-sm leading-6 text-[#555965]">
        {trimmed.replace(/\*\*/g, "")}
      </p>
    );
  });
}

export default function ChatWorkspace({
  onTripPlan,
  selectedSessionId,
  onSessionChange,
  userInitial,
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const streamingSessionIdRef = useRef(null);
  const fullChatTitle =
    messages
      .find((item) => item.role === "user")
      ?.content.replace(/\s+/g, " ")
      .trim() || "New Trip";
  const chatTitle =
    fullChatTitle.length > 45
      ? `${fullChatTitle.slice(0, 42).trimEnd()}...`
      : fullChatTitle;

  useEffect(() => {
    let active = true;

    if (!selectedSessionId) {
      setMessages([]);
      setMessage("");
      return () => {
        active = false;
      };
    }

    if (streamingSessionIdRef.current === selectedSessionId) {
      streamingSessionIdRef.current = null;
      return () => {
        active = false;
      };
    }

    async function loadConversation() {
      const token = localStorage.getItem("access_token");

      if (!token) return;

      setIsLoadingHistory(true);

      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/sessions/${selectedSessionId}/messages`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

        if (!response.ok) {
          throw new Error("Unable to load this conversation.");
        }

        const data = await response.json();

        if (!active) return;

        const restoredMessages = data.messages.map((item) => {
          const isUser = item.role === "user";

          return {
            role: isUser ? "user" : "assistant",
            content: isUser
              ? formatStoredUserMessage(item.message)
              : formatTripResponse(
                  sanitizeAssistantResponse(item.message),
                ),
          };
        });

        setMessages(restoredMessages);

        const latestAssistantResponse = [...data.messages]
          .reverse()
          .find((item) => item.role !== "user");

        if (latestAssistantResponse) {
          if (latestAssistantResponse.trip_plan) {
            onTripPlan?.(latestAssistantResponse.trip_plan);
            return;
          }

          try {
            const parsedResponse = JSON.parse(
              latestAssistantResponse.message
                .trim()
                .replace(/^```(?:json)?\s*/i, "")
                .replace(/\s*```$/, ""),
            );
            onTripPlan?.(parsedResponse);
          } catch {
            onTripPlan?.(null);
          }
        }
      } catch (error) {
        if (active) {
          setMessages([
            {
              role: "assistant",
              content: `Error: ${error.message}`,
            },
          ]);
        }
      } finally {
        if (active) setIsLoadingHistory(false);
      }
    }

    loadConversation();

    return () => {
      active = false;
    };
  }, [onTripPlan, selectedSessionId]);

  const handleSubmit = async (e) => {
    e?.preventDefault();

    const userMessage = message.trim();

    if (!userMessage || isLoading) return;

    const token = localStorage.getItem("access_token");

    if (!token) {
      router.replace("/login");
      return;
    }

    setMessage("");

    setMessages((prev) => [
      ...prev,
      { role: "user", content: userMessage },
      { role: "assistant", content: "" },
    ]);

    setIsLoading(true);

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/chat/stream`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            message: userMessage,
            session_id: selectedSessionId,
          }),
        },
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || "Something went wrong.");
      }

      if (!response.body) {
        throw new Error("Streaming is not supported by this response.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let buffer = "";
      let assistantText = "";
      let streamCompleted = false;

      const updateAssistantMessage = (text) => {
        setMessages((prev) => {
          const updated = [...prev];
          const lastIndex = updated.length - 1;

          updated[lastIndex] = {
            ...updated[lastIndex],
            content: text,
          };

          return updated;
        });
      };

      const processEvent = (rawEvent) => {
        const lines = rawEvent.split("\n");

        let eventName = "message";
        let eventData = "";

        for (const line of lines) {
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
          }

          if (line.startsWith("data:")) {
            eventData += line.slice(5).trim();
          }
        }

        if (!eventData) return;

        const data = JSON.parse(eventData);

        if (eventName === "session") {
          if (data.session_id !== selectedSessionId) {
            streamingSessionIdRef.current = data.session_id;
          }
          onSessionChange?.(data.session_id);
        }

        if (eventName === "token") {
          assistantText += data.text || "";
          updateAssistantMessage(assistantText);
        }

        if (eventName === "trip") {
          onTripPlan?.(data.plan);
        }

        if (eventName === "error") {
          throw new Error(data.message || "AI response failed.");
        }

        if (eventName === "done") {
          streamCompleted = true;
        }
      };

      while (true) {
        const { value, done } = await reader.read();

        if (done) break;

        buffer += decoder
          .decode(value, { stream: true })
          .replace(/\r\n/g, "\n");

        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const event of events) {
          if (event.trim()) {
            processEvent(event);
          }
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        processEvent(buffer);
      }

      if (!streamCompleted) {
        throw new Error("The response ended before completion.");
      }

      if (!assistantText.trim()) {
        updateAssistantMessage(
          "I couldn't generate a response. Please try again.",
        );
      } else {
        if (!assistantText.trim()) {
          updateAssistantMessage(
            "Your trip plan is ready.",
          );
        }
      }
    } catch (error) {
      console.error("Chat error:", error);

      setMessages((prev) => {
        const updated = [...prev];

        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          content: `Error: ${error.message}`,
        };

        return updated;
      });
    } finally {
      setIsLoading(false);
    }
  };

  function handleNewChat() {
    setMessages([]);
    setMessage("");
    onSessionChange?.(null);
    onTripPlan?.(null);
  }

  async function copyMessage(content) {
    await navigator.clipboard.writeText(content);
  }

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-white">
      {/* Header */}
      <header className="flex h-[65px] shrink-0 items-center justify-between border-b border-[#eeeeF2] px-5 md:px-7">
        <div className="min-w-0 flex-1">
          <h2
            className="block max-w-full truncate text-sm font-semibold text-[#30313a]"
            title={fullChatTitle}
          >
            {chatTitle}
          </h2>
          <p className="mt-0.5 text-[11px] text-gray-400">
            Plan your next adventure
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleNewChat}
            disabled={isLoading}
            className="ml-3 flex shrink-0 items-center gap-2 rounded-lg bg-[#9855e8] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#8544d4] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={14} />
            New Trip
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex shrink-0 items-center justify-center gap-1 border-b border-[#f0f0f3] px-4 py-3">
        <button className="flex items-center gap-1.5 rounded-full border border-[#e9e5f2] bg-[#f6f0ff] px-3 py-1.5 text-xs font-semibold text-[#9250df]">
          <MessageSquare size={13} />
          Chat
        </button>

        <button className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-gray-500 hover:bg-gray-50">
          <Search size={13} />
          Search
        </button>

        <button className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-gray-500 hover:bg-gray-50">
          <Heart size={13} />
          Saved
        </button>
      </div>

      {/* Messages */}
      <div className="custom-scrollbar flex-1 overflow-y-auto px-4 py-6 md:px-7">
        <div className="mx-auto max-w-[690px] space-y-6">
          {messages.length === 0 ? (
            <div className="flex min-h-[350px] flex-col items-center justify-center text-center">
              <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f4edff] text-[#9855e8]">
                <Sparkles size={25} />
              </div>

              <h2 className="text-2xl font-semibold text-[#292a31]">
                Where would you like to go?
              </h2>

              <p className="mt-2 max-w-sm text-sm leading-6 text-gray-400">
                Tell Triply about your destination, budget and travel
                preferences to start planning.
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {[
                  "Plan a Manali trip",
                  "Explore Uttarakhand",
                  "Budget Goa vacation",
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => setMessage(suggestion)}
                    className="rounded-full border border-[#e9e9ef] px-3 py-2 text-xs text-gray-500 transition hover:border-[#c7a5f0] hover:text-[#9250df]"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((item, index) => (
              <div
                key={`${item.role}-${index}`}
                className={`flex items-start gap-2.5 ${
                  item.role === "user" ? "justify-end" : ""
                }`}
              >
                {item.role === "assistant" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#17191f] text-white">
                    <Sparkles size={16} />
                  </div>
                )}

                <div
                  className={`max-w-[90%] rounded-2xl px-4 py-3 ${
                    item.role === "user"
                      ? "rounded-tr-sm bg-[#f2f0f7]"
                      : "flex-1 border border-[#ededf1] bg-white shadow-sm"
                  }`}
                >
                  {item.role === "assistant" && (
                    <p className="mb-2 text-sm font-semibold text-[#292a31]">
                      Triply AI
                    </p>
                  )}

                  {item.role === "assistant" ? (
                    item.content ? (
                      <div className="whitespace-pre-wrap">
                        {renderAssistantContent(item.content)}
                      </div>
                    ) : (
                      <p className="text-sm leading-6 text-gray-400">
                        {isLoadingHistory
                          ? "Loading conversation..."
                          : isLoading
                            ? "Triply is thinking..."
                            : ""}
                      </p>
                    )
                  ) : (
                    <p className="whitespace-pre-wrap text-sm leading-6 text-[#555965]">
                      {item.content}
                    </p>
                  )}

                  {item.role === "assistant" && item.content && (
                    <button
                      onClick={() => copyMessage(item.content)}
                      className="mt-3 rounded-lg p-2 text-gray-400 hover:bg-gray-100"
                      aria-label="Copy response"
                    >
                      <Copy size={14} />
                    </button>
                  )}
                </div>

                {item.role === "user" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#eee5ff] text-xs font-bold text-[#8751ce]">
                    {userInitial || "?"}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-[#eeeeF2] bg-white px-4 pb-4 pt-3 md:px-7">
        <div className="mx-auto max-w-[690px]">
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-[#e6e6ec] bg-white p-3 shadow-[0_2px_12px_rgba(0,0,0,0.035)] focus-within:border-[#c6a3f2]"
          >
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form.requestSubmit();
                }
              }}
              placeholder="Ask anything about your next trip..."
              rows={2}
              className="max-h-32 min-h-[55px] w-full resize-none bg-transparent px-1 py-1 text-sm text-[#30313a] outline-none placeholder:text-gray-400"
            />

            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2 text-gray-400">
                <Bot size={16} aria-hidden="true" />
                <span className="text-[10px]">
                  AI can help plan your journey
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={!message.trim() || isLoading}
                  aria-label="Send message"
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#9855e8] text-white transition hover:bg-[#8544d4] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isLoading ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <ArrowUp size={18} />
                  )}
                </button>
              </div>
            </div>
          </form>

          <p className="mt-2 text-center text-[10px] text-gray-400">
            Triply AI can make mistakes. Verify travel details before booking.
          </p>
        </div>
      </div>
    </section>
  );
}
