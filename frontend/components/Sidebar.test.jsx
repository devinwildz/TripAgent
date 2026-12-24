import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";

import Sidebar from "./Sidebar";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
  }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("Sidebar home link", () => {
  it("links the Triply logo to the landing page", () => {
    render(
      <Sidebar
        isOpen={false}
        onClose={vi.fn()}
        onSelectConversation={vi.fn()}
        selectedSessionId={null}
      />,
    );

    expect(screen.getByRole("link", { name: "Triply home" })).toHaveAttribute(
      "href",
      "/",
    );
  });
});

describe("Sidebar conversation deletion", () => {
  it("deletes a conversation and notifies the parent", async () => {
    localStorage.setItem("access_token", "test-token");
    global.fetch = vi.fn(async (url) => {
      if (url.endsWith("/auth/me")) {
        return { ok: true, json: async () => ({ email: "traveler@example.com" }) };
      }

      if (url.endsWith("/sessions")) {
        return {
          ok: true,
          json: async () => [
            { session_id: "session-1", title: "Manali trip" },
          ],
        };
      }

      return { ok: true };
    });

    const onDeleteConversation = vi.fn();

    render(
      <Sidebar
        isOpen
        onClose={vi.fn()}
        onNewTrip={vi.fn()}
        onSelectConversation={vi.fn()}
        onDeleteConversation={onDeleteConversation}
        selectedSessionId="session-1"
      />,
    );

    const deleteButton = await screen.findByRole("button", {
      name: "Delete Manali trip",
    });
    fireEvent.click(deleteButton);

    expect(toast).toHaveBeenCalledWith(
      'Delete "Manali trip"?',
      expect.objectContaining({
        action: expect.objectContaining({ label: "Delete" }),
        cancel: expect.objectContaining({ label: "Cancel" }),
      }),
    );

    await toast.mock.calls[0][1].action.onClick();

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/sessions/session-1"),
        expect.objectContaining({
          method: "DELETE",
          headers: { Authorization: "Bearer test-token" },
        }),
      );
    });

    expect(onDeleteConversation).toHaveBeenCalledWith("session-1");
    expect(screen.queryByText("Manali trip")).not.toBeInTheDocument();
  });

  it("does not delete until the toast confirmation action is selected", async () => {
    localStorage.setItem("access_token", "test-token");
    global.fetch = vi.fn(async (url) =>
      url.endsWith("/sessions")
        ? {
            ok: true,
            json: async () => [
              { session_id: "session-1", title: "Manali trip" },
            ],
          }
        : { ok: true, json: async () => ({}) },
    );

    render(
      <Sidebar
        isOpen
        onClose={vi.fn()}
        onNewTrip={vi.fn()}
        onSelectConversation={vi.fn()}
        selectedSessionId={null}
      />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "Delete Manali trip" }),
    );

    expect(toast).toHaveBeenCalledOnce();
    expect(global.fetch).not.toHaveBeenCalledWith(
      expect.stringContaining("/sessions/session-1"),
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(screen.getByText("Manali trip")).toBeInTheDocument();
  });
});
