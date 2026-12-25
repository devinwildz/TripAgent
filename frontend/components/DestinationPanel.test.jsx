import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import DestinationPanel from "./DestinationPanel";

afterEach(cleanup);

describe("DestinationPanel travel details", () => {
  it("shows transport options and travel tips from the trip plan", () => {
    render(
      <DestinationPanel
        tripData={{
          trip_plan: {
            destination: "Manali",
            itinerary: [],
            budget_breakdown: {},
            transport_options: [
              {
                mode: "Train",
                provider: "Indian Railways",
                estimated_duration: "12 hours",
                estimated_fare: "INR 1,200",
                notes: "Book in advance.",
                booking_url: "https://example.com/book",
              },
            ],
            travel_tips: ["Carry warm layers."],
          },
        }}
      />,
    );

    expect(screen.getByText("Transport options")).toBeInTheDocument();
    expect(screen.getByText("Train · Indian Railways")).toBeInTheDocument();
    expect(screen.getByText("Duration: 12 hours")).toBeInTheDocument();
    expect(screen.getByText("Estimated fare: INR 1,200")).toBeInTheDocument();
    expect(screen.getByText("Travel tips")).toBeInTheDocument();
    expect(screen.getByText("Carry warm layers.")).toBeInTheDocument();
  });

  it("shows fallback text when transport and tip data are missing", () => {
    render(
      <DestinationPanel
        tripData={{
          trip_plan: {
            destination: "Manali",
            itinerary: [],
          },
        }}
      />,
    );

    expect(
      screen.getByText("No transport options were available for this route."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No travel tips were included in this itinerary."),
    ).toBeInTheDocument();
  });
});
