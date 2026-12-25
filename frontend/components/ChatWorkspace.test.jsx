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

    global.fetch = vi.fn(async (url) => {
      if (String(url).endsWith("/saved-trips")) {
        return { ok: true, json: async () => [] };
      }

      return {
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
      };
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

    const generateButton = screen.getByRole("button", {
      name: "Generate my trip",
    });
    expect(generateButton).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Destination"), {
      target: { value: "Goa" },
    });
    fireEvent.change(screen.getByLabelText("Starting location"), {
      target: { value: "Mumbai" },
    });
    fireEvent.change(screen.getByLabelText("Number of days"), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByLabelText("Number of travelers"), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByLabelText("Total budget (INR)"), {
      target: { value: "30000" },
    });
    fireEvent.click(generateButton);

    expect(
      await screen.findByText("Here is your Goa itinerary."),
    ).toBeInTheDocument();
    expect(onTripPlan).toHaveBeenCalledWith(tripPlan);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain("/chat/stream");
    const requestBody = JSON.parse(options.body);
    expect(requestBody.message).toContain("trip to Goa from Mumbai");
    expect(requestBody.message).toContain("Duration: 3 days.");
    expect(requestBody.message).toContain("Travelers: 2.");
    expect(requestBody.message).toContain("Total budget: INR 30000.");
  });
});

describe("ChatWorkspace saved trips", () => {
  beforeEach(() => {
    localStorage.setItem("access_token", "test-token");
  });

  it("saves the itinerary attached to its own assistant response", async () => {
    const makeTrip = (destination) => ({
      status: "complete",
      trip_context: {
        destination,
        duration_days: 1,
        travelers: 2,
        total_budget: 1000,
        currency: "INR",
      },
      trip_plan: {
        destination,
        duration_days: 1,
        estimated_budget: 1000,
        currency: "INR",
        itinerary: [
          {
            day: 1,
            title: `Explore ${destination}`,
            activities: [`Visit ${destination}`],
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
    });

    const manaliTrip = makeTrip("Manali");
    const goaTrip = makeTrip("Goa");
    global.fetch = vi.fn(async (url, options) => {
      if (String(url).endsWith("/saved-trips") && !options.method) {
        return { ok: true, json: async () => [] };
      }

      if (String(url).includes("/sessions/session-1/messages")) {
        return {
          ok: true,
          json: async () => ({
            messages: [
              { role: "user", message: "Plan Manali" },
              {
                role: "assistant",
                message: "Manali itinerary",
                trip_plan: manaliTrip,
              },
              { role: "user", message: "Plan Goa" },
              {
                role: "assistant",
                message: "Goa itinerary",
                trip_plan: goaTrip,
              },
            ],
          }),
        };
      }

      expect(options.method).toBe("POST");
      return {
        ok: true,
        json: async () => ({ id: "saved-1", destination: "Manali" }),
      };
    });

    render(
      <ChatWorkspace
        selectedSessionId="session-1"
        onSessionChange={vi.fn()}
        onTripPlan={vi.fn()}
      />,
    );

    const saveManaliButton = await screen.findByRole("button", {
      name: "Save Manali trip",
    });
    fireEvent.click(saveManaliButton);

    await waitFor(() => {
      const saveCall = global.fetch.mock.calls.find(
        ([url, options]) =>
          String(url).endsWith("/saved-trips") && options.method === "POST",
      );
      expect(saveCall).toBeDefined();
      expect(JSON.parse(saveCall[1].body).trip.trip_plan.destination).toBe(
        "Manali",
      );
    });

    expect(
      await screen.findByRole("button", { name: "Saved Manali trip" }),
    ).toBeDisabled();
  });

  it("restores the saved state for a trip after reloading its conversation", async () => {
    const trip = {
      status: "complete",
      trip_context: {
        origin: "Dehradun",
        destination: "Manali",
        duration_days: 2,
        travelers: 1,
        total_budget: 80000,
        currency: "INR",
      },
      trip_plan: {
        destination: "Manali",
        duration_days: 2,
        estimated_budget: 80000,
        currency: "INR",
        itinerary: [
          {
            day: 1,
            title: "Explore Manali",
            activities: ["Visit Hadimba Temple"],
          },
        ],
        budget_breakdown: {
          accommodation: 28000,
          food: 16000,
          transportation: 20000,
          activities: 8000,
          emergency_buffer: 8000,
        },
        transport_options: [],
        travel_tips: ["Carry warm layers."],
      },
    };
    const savedTrip = {
      id: "saved-manali",
      destination: "Manali",
      trip_data: trip,
    };
    global.fetch = vi.fn(async (url) => {
      if (String(url).endsWith("/saved-trips")) {
        return { ok: true, json: async () => [savedTrip] };
      }

      return {
        ok: true,
        json: async () => ({
          messages: [
            { role: "user", message: "Plan a trip to Manali" },
            {
              role: "assistant",
              message: "Here is your Manali itinerary.",
              trip_plan: trip,
            },
          ],
        }),
      };
    });

    render(
      <ChatWorkspace
        selectedSessionId="session-1"
        onSessionChange={vi.fn()}
        onTripPlan={vi.fn()}
      />,
    );

    expect(
      await screen.findByRole("button", { name: "Saved Manali trip" }),
    ).toBeDisabled();
    expect(
      global.fetch.mock.calls.some(([url]) =>
        String(url).endsWith("/saved-trips"),
      ),
    ).toBe(true);
  });

  it("shows a saved itinerary card without loading its chat", async () => {
    const savedTrip = {
      id: "saved-1",
      title: "Manali trip",
      destination: "Manali",
      created_at: "2026-12-24T00:00:00Z",
      trip_data: {
        status: "complete",
        trip_context: { origin: "Dehradun", travelers: 2 },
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
          travel_tips: [],
        },
      },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [savedTrip],
    });

    render(
      <ChatWorkspace
        selectedSessionId={null}
        activeView="saved"
        onSessionChange={vi.fn()}
        onTripPlan={vi.fn()}
      />,
    );

    expect(await screen.findByText("Manali")).toBeInTheDocument();
    expect(
      global.fetch.mock.calls.some(([url]) =>
        String(url).endsWith("/saved-trips"),
      ),
    ).toBe(true);

    fireEvent.click(
      screen.getByRole("button", { name: "View itinerary" }),
    );

    expect(screen.getByText("Day 1: Explore Manali")).toBeInTheDocument();
    expect(screen.getByText("Visit Hadimba Temple")).toBeInTheDocument();
  });
});
