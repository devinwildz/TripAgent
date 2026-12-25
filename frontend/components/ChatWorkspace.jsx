"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Bot,
  ArrowUp,
  ArrowLeft,
  Copy,
  Plus,
  BookmarkCheck,
  BookmarkPlus,
  CalendarDays,
  ChevronDown,
  MapPin,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";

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

function stableSerialize(value) {
  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }

  if (value && typeof value === "object") {
    const entries = Object.keys(value)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableSerialize(value[key])}`,
      );
    return `{${entries.join(",")}}`;
  }

  return JSON.stringify(value);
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

function getActivityText(activity) {
  if (typeof activity === "string") return activity;
  if (!activity || typeof activity !== "object") return String(activity);
  return activity.activity || activity.title || activity.description || "Activity";
}

function SavedTripsPanel({
  savedTrips,
  hasLoadedSavedTrips,
  savedTripsError,
  onRetry,
  onDelete,
  onBackToChat,
}) {
  const [expandedTripId, setExpandedTripId] = useState(null);
  const pageHeader = (
    <div className="mb-6 flex items-start justify-between gap-4">
      <div>
        <h2 className="text-xl font-semibold text-[#292a31]">Saved trips</h2>
        <p className="mt-1 text-sm text-gray-500">
          Your itineraries are saved separately from chat history.
        </p>
      </div>
      <button
        type="button"
        onClick={onBackToChat}
        className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#e9eaf0] px-3 py-2 text-sm font-semibold text-[#666b76] transition hover:bg-[#f7f7f9] hover:text-[#9250df]"
      >
        <ArrowLeft size={15} />
        Back to chat
      </button>
    </div>
  );

  if (!hasLoadedSavedTrips) {
    return (
      <div className="flex flex-1 flex-col p-5 md:p-7">
        {pageHeader}
        <div className="flex flex-1 items-center justify-center text-sm text-gray-400">
          Loading saved trips...
        </div>
      </div>
    );
  }

  if (savedTripsError) {
    return (
      <div className="flex flex-1 flex-col p-5 md:p-7">
        {pageHeader}
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-sm text-red-500">{savedTripsError}</p>
          <button
            onClick={onRetry}
            className="rounded-lg bg-[#9855e8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#8544d4]"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (savedTrips.length === 0) {
    return (
      <div className="flex flex-1 flex-col p-5 md:p-7">
        {pageHeader}
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
          <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-[#f4edff] text-[#9855e8]">
            <BookmarkCheck size={25} />
          </div>
          <h3 className="text-lg font-semibold text-[#292a31]">No saved trips yet</h3>
          <p className="mt-2 max-w-sm text-sm leading-6 text-gray-400">
            Save a finished itinerary from any chat. Saved trips stay here even
            after you delete the conversation.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="custom-scrollbar flex-1 overflow-y-auto px-5 py-6 md:px-7">
      <div className="w-full max-w-6xl">
        {pageHeader}

        <div className="grid gap-4 md:grid-cols-2">
          {savedTrips.map((savedTrip) => {
            const tripPlan = savedTrip.trip_data?.trip_plan || {};
            const tripContext = savedTrip.trip_data?.trip_context || {};
            const itinerary = tripPlan.itinerary || [];
            const isExpanded = expandedTripId === savedTrip.id;
            const duration = tripPlan.duration_days || tripContext.duration_days;
            const budget =
              tripPlan.estimated_budget ?? tripContext.total_budget;
            const currency = tripPlan.currency || tripContext.currency || "INR";
            const travelers = tripContext.travelers;
            const origin = tripContext.origin;

            return (
              <article
                key={savedTrip.id}
                className="overflow-hidden rounded-2xl border border-[#e9eaf0] bg-white shadow-sm"
              >
                <div className="flex items-start justify-between gap-3 bg-[#f4edff] p-4">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9250df]">
                      Saved itinerary
                    </p>
                    <h3 className="mt-1 truncate text-lg font-semibold text-[#292a31]">
                      {savedTrip.destination}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDelete(savedTrip)}
                    aria-label={`Delete saved ${savedTrip.destination} trip`}
                    title="Remove saved trip"
                    className="rounded-lg p-2 text-gray-400 transition hover:bg-white hover:text-red-500"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <div className="p-4">
                  <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-gray-500">
                    {duration && (
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays size={14} className="text-[#9855e8]" />
                        {duration} {duration === 1 ? "day" : "days"}
                      </span>
                    )}
                    {origin && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={14} className="text-[#9855e8]" />
                        From {origin}
                      </span>
                    )}
                    {travelers && (
                      <span className="inline-flex items-center gap-1.5">
                        <Users size={14} className="text-[#9855e8]" />
                        {travelers} {travelers === 1 ? "traveler" : "travelers"}
                      </span>
                    )}
                  </div>

                  {budget !== undefined && budget !== null && (
                    <p className="mt-3 text-sm font-semibold text-[#454650]">
                      Estimated budget: {currency} {Number(budget).toLocaleString()}
                    </p>
                  )}

                  <p className="mt-2 text-xs text-gray-400">
                    Saved {new Date(savedTrip.created_at).toLocaleDateString()}
                  </p>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedTripId(isExpanded ? null : savedTrip.id)
                    }
                    aria-expanded={isExpanded}
                    className="mt-4 flex w-full items-center justify-between border-t border-[#e9eaf0] pt-3 text-sm font-semibold text-[#9250df]"
                  >
                    {isExpanded ? "Hide itinerary" : "View itinerary"}
                    <ChevronDown
                      size={16}
                      className={`transition-transform ${isExpanded ? "rotate-180" : ""}`}
                    />
                  </button>

                  {isExpanded && (
                    <div className="mt-3 space-y-4">
                      {itinerary.map((day) => (
                        <div key={day.day}>
                          <h4 className="text-sm font-semibold text-[#292a31]">
                            Day {day.day}: {day.title}
                          </h4>
                          <ul className="mt-1 list-outside list-disc space-y-1 pl-4 text-xs leading-5 text-gray-600">
                            {(day.activities || []).map((activity, index) => (
                              <li key={`${day.day}-${index}`}>
                                {getActivityText(activity)}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                      {tripPlan.budget_breakdown && (
                        <div className="border-t border-[#e9eaf0] pt-3">
                          <h4 className="text-sm font-semibold text-[#292a31]">
                            Budget breakdown
                          </h4>
                          <dl className="mt-2 grid grid-cols-1 gap-y-1.5 text-xs">
                            {Object.entries(tripPlan.budget_breakdown).map(
                              ([category, amount]) => (
                                <div
                                  key={category}
                                  className="flex items-start justify-between gap-3 text-gray-500"
                                >
                                  <dt className="min-w-0 capitalize">
                                    {category.replace(/_/g, " ")}
                                  </dt>
                                  <dd className="shrink-0 text-right font-medium text-[#454650]">
                                    {currency} {Number(amount).toLocaleString()}
                                  </dd>
                                </div>
                              ),
                            )}
                          </dl>
                        </div>
                      )}
                      {tripPlan.transport_options?.length > 0 && (
                        <div className="border-t border-[#e9eaf0] pt-3">
                          <h4 className="text-sm font-semibold text-[#292a31]">
                            Transport options
                          </h4>
                          <ul className="mt-1 space-y-2 text-xs leading-5 text-gray-600">
                            {tripPlan.transport_options.map((option, index) => (
                              <li key={`${option.mode}-${index}`}>
                                <span className="font-semibold">
                                  {option.mode}
                                </span>
                                {option.estimated_duration &&
                                  ` · ${option.estimated_duration}`}
                                {option.estimated_fare &&
                                  ` · ${option.estimated_fare}`}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {tripPlan.travel_tips?.length > 0 && (
                        <div className="border-t border-[#e9eaf0] pt-3">
                          <h4 className="text-sm font-semibold text-[#292a31]">
                            Travel tips
                          </h4>
                          <ul className="mt-1 list-outside list-disc space-y-1 pl-4 text-xs leading-5 text-gray-600">
                            {tripPlan.travel_tips.map((tip, index) => (
                              <li key={index}>{tip}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}

let nextMessageId = 0;

function createMessageId() {
  nextMessageId += 1;
  return `${Date.now()}-${nextMessageId}`;
}

export default function ChatWorkspace({
  onTripPlan,
  selectedSessionId,
  onSessionChange,
  userInitial,
  activeView = "chat",
  onViewChange,
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [tripRequest, setTripRequest] = useState({
    destination: "",
    origin: "",
    durationDays: "",
    travelers: "",
    budget: "",
  });
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [savedTrips, setSavedTrips] = useState([]);
  const [hasLoadedSavedTrips, setHasLoadedSavedTrips] = useState(false);
  const [savedTripsError, setSavedTripsError] = useState("");
  const [savedTripsRefreshKey, setSavedTripsRefreshKey] = useState(0);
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

        const restoredMessages = data.messages.map((item, index) => {
          const isUser = item.role === "user";

          return {
            id: `${selectedSessionId}-${index}`,
            role: isUser ? "user" : "assistant",
            content: isUser
              ? formatStoredUserMessage(item.message)
              : formatTripResponse(
                  sanitizeAssistantResponse(item.message),
                ),
            tripPlan:
              !isUser && item.trip_plan?.status === "complete"
                ? item.trip_plan
                : null,
            saveStatus: "idle",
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

  useEffect(() => {
    if (hasLoadedSavedTrips) return;
    if (activeView !== "saved" && !selectedSessionId) return;

    let active = true;
    const token = localStorage.getItem("access_token");
    if (!token) return;

    async function loadSavedTrips() {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/saved-trips`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );

        if (!response.ok) {
          throw new Error("Unable to load saved trips.");
        }

        const data = await response.json();
        if (active) {
          setSavedTrips(data);
          setSavedTripsError("");
        }
      } catch (error) {
        if (active) {
          console.error("Failed to load saved trips:", error);
          setSavedTripsError(error.message || "Unable to load saved trips.");
        }
      } finally {
        if (active) setHasLoadedSavedTrips(true);
      }
    }

    loadSavedTrips();

    return () => {
      active = false;
    };
  }, [
    activeView,
    hasLoadedSavedTrips,
    savedTripsRefreshKey,
    selectedSessionId,
  ]);

  async function saveTripForMessage(messageId, trip) {
    const token = localStorage.getItem("access_token");
    if (!token) {
      toast.error("Please sign in again to save this trip.");
      return;
    }

    setMessages((items) =>
      items.map((item) =>
        item.id === messageId ? { ...item, saveStatus: "saving" } : item,
      ),
    );

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/saved-trips`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ trip }),
        },
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          errorData.detail || errorData.message || "Unable to save this trip.",
        );
      }

      const savedTrip = await response.json();
      setSavedTrips((items) =>
        items.some((item) => item.id === savedTrip.id)
          ? items
          : [savedTrip, ...items],
      );
      setMessages((items) =>
        items.map((item) =>
          item.id === messageId
            ? {
                ...item,
                saveStatus: "saved",
                savedTripId: savedTrip.id,
              }
            : item,
        ),
      );
      toast.success(`${savedTrip.destination} trip saved.`);
    } catch (error) {
      console.error("Failed to save trip:", error);
      setMessages((items) =>
        items.map((item) =>
          item.id === messageId ? { ...item, saveStatus: "idle" } : item,
        ),
      );
      toast.error(error.message || "Unable to save this trip.");
    }
  }

  async function deleteSavedTrip(savedTrip) {
    const token = localStorage.getItem("access_token");
    if (!token) {
      toast.error("Please sign in again to delete this saved trip.");
      return;
    }

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/saved-trips/${savedTrip.id}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          errorData.detail || "Unable to delete this saved trip.",
        );
      }

      setSavedTrips((items) =>
        items.filter((item) => item.id !== savedTrip.id),
      );
      toast.success(`${savedTrip.destination} trip removed from Saved.`);
    } catch (error) {
      console.error("Failed to delete saved trip:", error);
      toast.error(error.message || "Unable to delete this saved trip.");
    }
  }

  const handleSubmit = async (e, submittedMessage = message) => {
    e?.preventDefault();

    const userMessage = submittedMessage.trim();

    if (!userMessage || isLoading) return;

    const token = localStorage.getItem("access_token");

    if (!token) {
      router.replace("/login");
      return;
    }

    setMessage("");
    const userMessageId = createMessageId();
    const assistantMessageId = createMessageId();

    setMessages((prev) => [
      ...prev,
      { id: userMessageId, role: "user", content: userMessage },
      {
        id: assistantMessageId,
        role: "assistant",
        content: "",
        tripPlan: null,
        saveStatus: "idle",
      },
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
          return prev.map((item) =>
            item.id === assistantMessageId
              ? { ...item, content: text }
              : item,
          );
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
          setMessages((prev) =>
            prev.map((item) =>
              item.id === assistantMessageId
                ? { ...item, tripPlan: data.plan }
                : item,
            ),
          );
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
        return prev.map((item) =>
          item.id === assistantMessageId
            ? { ...item, content: `Error: ${error.message}` }
            : item,
        );
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleTripRequestSubmit = (event) => {
    const prompt = [
      `Plan a trip to ${tripRequest.destination.trim()} from ${tripRequest.origin.trim()}.`,
      `Duration: ${tripRequest.durationDays} days.`,
      `Travelers: ${tripRequest.travelers}.`,
      `Total budget: INR ${tripRequest.budget}.`,
      "Generate the complete itinerary now. Do not ask follow-up questions; use a balanced travel style and reasonable assumptions for any optional details not provided.",
    ].join(" ");

    void handleSubmit(event, prompt);
  };

  function handleNewChat() {
    setMessages([]);
    setMessage("");
    setTripRequest({
      destination: "",
      origin: "",
      durationDays: "",
      travelers: "",
      budget: "",
    });
    onSessionChange?.(null);
    onTripPlan?.(null);
    onViewChange?.("chat");
  }

  async function copyMessage(content) {
    await navigator.clipboard.writeText(content);
  }

  const savedTripFingerprints = new Set(
    savedTrips.map((savedTrip) => stableSerialize(savedTrip.trip_data)),
  );

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-white">
      {/* Header */}
      {activeView !== "saved" && (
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
      )}

      {activeView === "saved" ? (
        <SavedTripsPanel
          savedTrips={savedTrips}
          hasLoadedSavedTrips={hasLoadedSavedTrips}
          savedTripsError={savedTripsError}
          onRetry={() => {
            setHasLoadedSavedTrips(false);
            setSavedTripsRefreshKey((key) => key + 1);
          }}
          onDelete={deleteSavedTrip}
          onBackToChat={() => onViewChange?.("chat")}
        />
      ) : (
        <>
      {/* Messages */}
      <div className="custom-scrollbar flex-1 overflow-y-auto px-4 py-6 md:px-7">
        <div className="mx-auto max-w-[690px] space-y-6">
          {messages.length === 0 ? (
            <div className="mx-auto flex min-h-[420px] max-w-[640px] flex-col justify-center py-4">
              <div className="mb-6 text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f4edff] text-[#9855e8]">
                  <Sparkles size={23} />
                </div>
                <h2 className="text-2xl font-semibold text-[#292a31]">
                  Plan your trip in one go
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-400">
                  Add your trip details once. Triply will use them to create a
                  complete itinerary without asking these questions again.
                </p>
              </div>

              <form
                onSubmit={handleTripRequestSubmit}
                className="rounded-2xl border border-[#e9eaf0] bg-white p-5 shadow-sm sm:p-6"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <label
                    htmlFor="trip-destination"
                    className="text-xs font-semibold text-[#454650]"
                  >
                    Destination
                    <input
                      id="trip-destination"
                      required
                      value={tripRequest.destination}
                      onChange={(event) =>
                        setTripRequest((current) => ({
                          ...current,
                          destination: event.target.value,
                        }))
                      }
                      placeholder="e.g. Manali"
                      className="mt-2 h-11 w-full rounded-xl border border-[#e6e6ec] px-3 text-sm font-normal text-[#30313a] outline-none placeholder:text-gray-400 focus:border-[#9855e8]"
                    />
                  </label>

                  <label
                    htmlFor="trip-origin"
                    className="text-xs font-semibold text-[#454650]"
                  >
                    Starting location
                    <input
                      id="trip-origin"
                      required
                      value={tripRequest.origin}
                      onChange={(event) =>
                        setTripRequest((current) => ({
                          ...current,
                          origin: event.target.value,
                        }))
                      }
                      placeholder="e.g. Mumbai"
                      className="mt-2 h-11 w-full rounded-xl border border-[#e6e6ec] px-3 text-sm font-normal text-[#30313a] outline-none placeholder:text-gray-400 focus:border-[#9855e8]"
                    />
                  </label>

                  <label
                    htmlFor="trip-duration"
                    className="text-xs font-semibold text-[#454650]"
                  >
                    Number of days
                    <input
                      id="trip-duration"
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={tripRequest.durationDays}
                      onChange={(event) =>
                        setTripRequest((current) => ({
                          ...current,
                          durationDays: event.target.value,
                        }))
                      }
                      placeholder="e.g. 3"
                      className="mt-2 h-11 w-full rounded-xl border border-[#e6e6ec] px-3 text-sm font-normal text-[#30313a] outline-none placeholder:text-gray-400 focus:border-[#9855e8]"
                    />
                  </label>

                  <label
                    htmlFor="trip-travelers"
                    className="text-xs font-semibold text-[#454650]"
                  >
                    Number of travelers
                    <input
                      id="trip-travelers"
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={tripRequest.travelers}
                      onChange={(event) =>
                        setTripRequest((current) => ({
                          ...current,
                          travelers: event.target.value,
                        }))
                      }
                      placeholder="e.g. 2"
                      className="mt-2 h-11 w-full rounded-xl border border-[#e6e6ec] px-3 text-sm font-normal text-[#30313a] outline-none placeholder:text-gray-400 focus:border-[#9855e8]"
                    />
                  </label>

                  <label
                    htmlFor="trip-budget"
                    className="text-xs font-semibold text-[#454650] sm:col-span-2"
                  >
                    Total budget (INR)
                    <input
                      id="trip-budget"
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={tripRequest.budget}
                      onChange={(event) =>
                        setTripRequest((current) => ({
                          ...current,
                          budget: event.target.value,
                        }))
                      }
                      placeholder="e.g. 80000"
                      className="mt-2 h-11 w-full rounded-xl border border-[#e6e6ec] px-3 text-sm font-normal text-[#30313a] outline-none placeholder:text-gray-400 focus:border-[#9855e8]"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={
                    isLoading ||
                    !tripRequest.destination.trim() ||
                    !tripRequest.origin.trim() ||
                    !tripRequest.durationDays ||
                    !tripRequest.travelers ||
                    !tripRequest.budget
                  }
                  className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#9855e8] text-sm font-semibold text-white transition hover:bg-[#8544d4] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Generate my trip
                  <ArrowUp size={17} />
                </button>
                <p className="mt-3 text-center text-[11px] text-gray-400">
                  One complete request. You can refine the itinerary in chat
                  afterward.
                </p>
              </form>
            </div>
          ) : (
            messages.map((item, index) => {
              const isSaved =
                item.saveStatus === "saved" ||
                (item.tripPlan?.status === "complete" &&
                  savedTripFingerprints.has(stableSerialize(item.tripPlan)));

              return (
              <div
                key={item.id || `${item.role}-${index}`}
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
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        onClick={() => copyMessage(item.content)}
                        className="rounded-lg p-2 text-gray-400 hover:bg-gray-100"
                        aria-label="Copy response"
                      >
                        <Copy size={14} />
                      </button>
                      {item.tripPlan?.status === "complete" &&
                        item.tripPlan.trip_plan && (
                          <button
                            type="button"
                            onClick={() =>
                              saveTripForMessage(item.id, item.tripPlan)
                            }
                            disabled={item.saveStatus === "saving" || isSaved}
                            aria-label={
                              isSaved
                                ? `Saved ${item.tripPlan.trip_plan.destination} trip`
                                : `Save ${item.tripPlan.trip_plan.destination} trip`
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#9250df] transition hover:bg-[#f4edff] disabled:cursor-default disabled:opacity-70"
                          >
                            {isSaved ? (
                              <BookmarkCheck size={14} />
                            ) : (
                              <BookmarkPlus size={14} />
                            )}
                            {item.saveStatus === "saving"
                              ? "Saving..."
                              : isSaved
                                ? "Saved"
                                : "Save trip"}
                          </button>
                        )}
                    </div>
                  )}
                </div>

                {item.role === "user" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#eee5ff] text-xs font-bold text-[#8751ce]">
                    {userInitial || "?"}
                  </div>
                )}
              </div>
              );
            })
          )}
        </div>
      </div>

      {/* Composer */}
      {messages.length > 0 && (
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
      )}
        </>
      )}
    </section>
  );
}
