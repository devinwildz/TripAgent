import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ChatWorkspace, {
  formatStoredUserMessage,
  formatTripResponse,
  sanitizeAssistantResponse,
} from "./ChatWorkspace";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ChatWorkspace response formatting", () => {
  it("renders clarification responses using the backend status", () => {
    const formatted = formatTripResponse(
      JSON.stringify({
        status: "needs_clarification",
        clarification_question: "How many days is your trip?",
      }),
    );

    expect(formatted).toBe("How many days is your trip?");
  });

  it("removes persisted contextual prompt wrappers", () => {
    const message = `CURRENT SAVED TRIP CONTEXT:

{"destination":"Manali"}

LATEST USER MESSAGE:

Keep the same destination.

Instructions:
- Preserve existing details.`;

    expect(formatStoredUserMessage(message)).toBe(
      "Keep the same destination.",
    );
  });

  it("removes raw trip JSON from restored assistant messages", () => {
    const message = `Here is your Manali itinerary.

<<<TRIP_JSON>>>
{"status":"complete","trip_plan":{"destination":"Manali"}}`;

    expect(sanitizeAssistantResponse(message)).toBe(
      "Here is your Manali itinerary.",
    );
  });
});

describe("ChatWorkspace conversation restoration", () => {
  beforeEach(() => {
    localStorage.setItem("access_token", "test-token");
  });

  it("loads stored messages and restores the latest trip plan", async () => {
    const tripPlan = {
      status: "complete",
      trip_context: { destination: "Manali" },
      trip_plan: {
        destination: "Manali",
        duration_days: 1,
        estimated_budget: 1000,
        currency: "INR",
        itinerary: [
          {
            day: 1,
            title: "Explore Manali",
            activities: ["Visit Hadimba Temple"],
          },
        ],
        budget_breakdown: {
          accommodation: 350,
          food: 200,
          transportation: 250,
          activities: 100,
          emergency_buffer: 100,
        },
        transport_options: [],
        travel_tips: [],
      },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        session_id: "session-1",
        messages: [
          {
            role: "user",
            message: "Plan a trip to Manali",
          },
          {
            role: "assistant",
            message: JSON.stringify(tripPlan),
          },
        ],
      }),
    });

    const onTripPlan = vi.fn();

    render(
      <ChatWorkspace
        selectedSessionId="session-1"
        onSessionChange={vi.fn()}
        onTripPlan={onTripPlan}
      />,
    );

    await waitFor(() =>
      expect(
        screen.getAllByText("Plan a trip to Manali"),
      ).not.toHaveLength(0),
    );

    expect(onTripPlan).toHaveBeenCalledWith(tripPlan);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("/sessions/session-1/messages"),
      expect.objectContaining({
        headers: {
          Authorization: "Bearer test-token",
        },
      }),
    );
  });
});

describe("ChatWorkspace streaming", () => {
  beforeEach(() => {
    localStorage.setItem("access_token", "test-token");
  });

  it("renders text chunks before applying the structured trip plan", async () => {
    const tripPlan = {
      status: "complete",
      trip_context: { destination: "Goa" },
      trip_plan: {
        destination: "Goa",
        duration_days: 3,
        estimated_budget: 30000,
        currency: "INR",
        itinerary: [],
        budget_breakdown: {
          accommodation: 10000,
          food: 6000,
          transportation: 7000,
          activities: 4000,
          emergency_buffer: 3000,
        },
        transport_options: [],
        travel_tips: [],
      },
    };
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        const events = [
          "event: session\ndata: {\"session_id\":\"session-1\"}\n\n",
          "event: token\ndata: {\"text\":\"Here is your \"}\n\n",
          "event: token\ndata: {\"text\":\"Goa itinerary.\"}\n\n",
          `event: trip\ndata: ${JSON.stringify({ plan: tripPlan })}\n\n`,
          "event: done\ndata: {}\n\n",
        ];

        events.forEach((event) => controller.enqueue(encoder.encode(event)));
        controller.close();
      },
    });

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: stream,
    });
    const onTripPlan = vi.fn();

    render(
      <ChatWorkspace
        selectedSessionId={null}
        onSessionChange={vi.fn()}
        onTripPlan={onTripPlan}
      />,
    );

    fireEvent.change(
      screen.getByPlaceholderText("Ask anything about your next trip..."),
      { target: { value: "Plan a Goa trip" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(
      await screen.findByText("Here is your Goa itinerary."),
    ).toBeInTheDocument();
    expect(onTripPlan).toHaveBeenCalledWith(tripPlan);
  });
});
