// What is tested: the toasts: their look, timing and texts.
//
// Cases:
// - the toast region:
//   - APP-7.2: says what was not saved, in a polite region, with only a Close
//     button
//   - APP-3.4: a failure is announced at once, in the destructive color
//   - APP-3.4: a failure has a warning icon, a plain toast has none and keeps
//     the inverted colors
//   - a new toast replaces the shown one
// - KEY-4.1: F6 moves the focus to the toast, and from there to its action and
//   its Close
// - toast timing and Close:
//   - a toast lasts 10 s
//   - a toast added without a timeout lasts 10 s
//   - Close is reachable for assistive technology on a normal toast
//   - ✕ closes a toast at once
// - showNotice:
//   - shows a neutral toast: no icon, the inverted colors, not an alert
// - showNotSaved with a reason:
//   - LIM-3.1: a general-limit refusal says the server's reason, not the
//     connection
//   - LIM-3.1: a quota refusal says the quota's text
//   - other failures keep the connection text

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act } from "react";
import { ApiRequestError } from "../api/client.ts";
import { describe, expect, it, vi } from "vitest";
import { showNotice, showNotSaved, toastManager, Toasts } from "./toasts.tsx";

describe("the toast region", () => {
  it("APP-7.2: says what was not saved, in a polite region, with only a Close button", () => {
    render(<Toasts />);

    act(() => {
      showNotSaved("Bananas");
    });

    const region = screen.getByRole("region");
    expect(
      within(region).getByText(
        "Bananas wasn't saved. Check your connection and try again.",
      ),
    ).toBeInTheDocument();
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(screen.getAllByRole("button", { hidden: true })).toHaveLength(1);
  });

  it("APP-3.4: a failure is announced at once, in the destructive color", () => {
    render(<Toasts />);

    act(() => {
      showNotSaved("Bananas");
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Bananas wasn't saved. Check your connection and try again.",
    );
    expect(screen.getByRole("alertdialog", { hidden: true })).toHaveClass(
      "bg-destructive",
    );
  });

  it("APP-3.4: a failure has a warning icon, a plain toast has none and keeps the inverted colors", () => {
    render(<Toasts />);

    act(() => {
      showNotSaved("Bananas");
    });
    const failure = screen.getByRole("alertdialog", { hidden: true });
    expect(failure.querySelector("svg.lucide-triangle-alert")).not.toBeNull();

    act(() => {
      toastManager.add({ description: "Bananas removed" });
    });
    const plain = screen.getByRole("dialog", { hidden: true });
    expect(plain.querySelector("svg.lucide-triangle-alert")).toBeNull();
    expect(plain).toHaveClass("bg-foreground", "text-background");
    expect(plain).not.toHaveClass("bg-destructive");
  });

  it("a new toast replaces the shown one", () => {
    render(<Toasts />);

    act(() => {
      showNotSaved("Bananas");
    });
    act(() => {
      showNotSaved("Milk");
    });

    const region = screen.getByRole("region");
    expect(within(region).getByText(/^Milk wasn't saved/)).toBeInTheDocument();
    expect(
      within(region).queryByText(/^Bananas wasn't saved/),
    ).not.toBeInTheDocument();
  });
});

it("KEY-4.1: F6 moves the focus to the toast, and from there to its action and its Close", async () => {
  const user = userEvent.setup();
  const undo = vi.fn();
  render(
    <>
      <button>Milk</button>
      <Toasts />
    </>,
  );
  act(() => {
    toastManager.add({
      description: "Removed Milk",
      actionProps: { children: "Undo", onClick: undo },
    });
  });
  act(() => {
    screen.getByRole("button", { name: "Milk" }).focus();
  });

  await user.keyboard("{F6}");
  expect(screen.getByRole("region", { name: "Notifications" })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole("dialog")).toHaveFocus();
  await user.tab();
  expect(screen.getByRole("button", { name: "Undo" })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
  await user.keyboard("{Enter}");
  await waitFor(() => {
    expect(screen.queryByText("Removed Milk")).not.toBeInTheDocument();
  });
  expect(screen.getByRole("button", { name: "Milk" })).toHaveFocus();
  expect(undo).not.toHaveBeenCalled();
});

describe("toast timing and Close", () => {
  it("a toast lasts 10 s", async () => {
    vi.useFakeTimers();
    try {
      render(<Toasts />);
      act(() => {
        showNotice("Saved");
      });
      await act(() => vi.advanceTimersByTimeAsync(9000));
      expect(screen.getByText("Saved")).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(2000));
      expect(screen.queryByText("Saved")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("a toast added without a timeout lasts 10 s", async () => {
    vi.useFakeTimers();
    try {
      render(<Toasts />);
      act(() => {
        toastManager.add({ description: "Welcome!" });
      });
      await act(() => vi.advanceTimersByTimeAsync(9000));
      expect(screen.getByText("Welcome!")).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(2000));
      expect(screen.queryByText("Welcome!")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("Close is reachable for assistive technology on a normal toast", () => {
    render(<Toasts />);
    act(() => {
      showNotice("Saved");
    });
    const close = screen.getByRole("button", { name: "Close" });
    expect(close.closest("[aria-hidden='true']")).toBeNull();
  });

  it("✕ closes a toast at once", async () => {
    render(<Toasts />);
    act(() => {
      showNotice("Saved");
    });
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByText("Saved")).not.toBeInTheDocument();
    });
  });
});

describe("showNotice", () => {
  it("shows a neutral toast: no icon, the inverted colors, not an alert", () => {
    render(<Toasts />);

    act(() => {
      showNotice("2 lists imported");
    });

    const toast = screen.getByRole("dialog", { hidden: true });
    expect(toast).toHaveTextContent("2 lists imported");
    expect(toast.querySelector("svg.lucide-triangle-alert")).toBeNull();
    expect(toast).toHaveClass("bg-foreground", "text-background");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("showNotSaved with a reason", () => {
  const refused = (code: string, message: string) =>
    new ApiRequestError(message, code === "quota_exceeded" ? 409 : 429, code);

  it("LIM-3.1: a general-limit refusal says the server's reason, not the connection", () => {
    render(<Toasts />);

    act(() => {
      showNotSaved(
        "Milk",
        refused(
          "too_many_requests",
          "Too many changes at once. Try again in a minute.",
        ),
      );
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Milk wasn't saved. Too many changes at once. Try again in a minute.",
    );
  });

  it("LIM-3.1: a quota refusal says the quota's text", () => {
    render(<Toasts />);

    act(() => {
      showNotSaved(
        "Milk",
        refused(
          "quota_exceeded",
          "You've reached the limit of 500 items on this list. Delete some to make room.",
        ),
      );
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Milk wasn't saved. You've reached the limit of 500 items on this list. Delete some to make room.",
    );
  });

  it("other failures keep the connection text", () => {
    render(<Toasts />);

    act(() => {
      showNotSaved("Milk", new ApiRequestError("x", 500, "internal_error"));
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Milk wasn't saved. Check your connection and try again.",
    );
  });
});
