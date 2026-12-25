// What is tested: the banner that says the connection is lost. The connection's
// state is set by hand (api/connection.test.ts tests how the app finds it).
//
// Cases:
// - NET-1.1: says that the connection is lost, in a polite region that is there
//   before it, and goes when the connection is back
// - NET-1.1: stays readable for a screen reader while a window is open
// - NET-1.1: sets --banner-height to its height, and clears it on leaving

import { onlineManager } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Sheet, SheetContent } from "@/components/ui/sheet.tsx";
import { OfflineBanner } from "./offline-banner.tsx";

function setOnline(online: boolean) {
  act(() => {
    onlineManager.setOnline(online);
  });
}

afterEach(() => {
  setOnline(true);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("OfflineBanner", () => {
  it("NET-1.1: says that the connection is lost, in a polite region that is there before it, and goes when the connection is back", () => {
    const { container } = render(<OfflineBanner />);
    const region = container.firstElementChild;
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toBeEmptyDOMElement();

    setOnline(false);
    expect(container.firstElementChild).toBe(region);
    expect(region).toHaveTextContent(
      /^No connection\. Changes are off until it is back\.$/,
    );

    setOnline(true);
    expect(region).toBeEmptyDOMElement();
  });

  it("NET-1.1: stays readable for a screen reader while a window is open", async () => {
    setOnline(false);
    render(
      <>
        <p>The page</p>
        <Sheet open>
          <SheetContent title="A window" side="bottom">
            Text
          </SheetContent>
        </Sheet>
        <OfflineBanner />
      </>,
    );
    await screen.findByRole("dialog", { name: "A window" });

    const hidden = '[aria-hidden="true"], [inert]';
    expect(screen.getByText("The page").closest(hidden)).not.toBeNull();
    expect(screen.getByText("No connection.").closest(hidden)).toBeNull();
  });

  it("NET-1.1: sets --banner-height to its height, and clears it on leaving", () => {
    const callbacks = new Set<() => void>();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        callback: () => void;
        constructor(callback: () => void) {
          this.callback = callback;
        }
        observe() {
          callbacks.add(this.callback);
        }
        disconnect() {
          callbacks.delete(this.callback);
        }
      },
    );
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(60);
    render(<OfflineBanner />);
    const style = document.documentElement.style;

    act(() => {
      callbacks.forEach((call) => {
        call();
      });
    });
    expect(style.getPropertyValue("--banner-height")).toBe("60px");

    cleanup();
    expect(style.getPropertyValue("--banner-height")).toBe("");
    expect(callbacks.size).toBe(0);
  });
});
