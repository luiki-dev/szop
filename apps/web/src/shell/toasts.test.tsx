import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act } from "react";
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
    expect(failure.querySelector("svg[aria-hidden='true']")).not.toBeNull();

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

  it("Close is reachable for assistive technology on an error toast", () => {
    render(<Toasts />);
    act(() => {
      showNotSaved("Bananas");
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
