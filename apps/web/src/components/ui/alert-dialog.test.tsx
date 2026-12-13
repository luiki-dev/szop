// What is tested: the confirmation dialog: Escape, and its Cancel button.
//
// Cases:
// - AlertDialog:
//   - Escape asks to close, and a busy dialog ignores it
//   - Escape with no onOpenChange is harmless
//   - Cancel is an outline button of the default size

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./alert-dialog.tsx";

const dialog = (props: { busy?: boolean; onOpenChange?: () => void }) =>
  render(
    <AlertDialog open {...props}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete?</AlertDialogTitle>
          <AlertDialogDescription>Gone for good.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>,
  );

describe("AlertDialog", () => {
  it("Escape asks to close, and a busy dialog ignores it", async () => {
    const onOpenChange = vi.fn();
    const { unmount } = dialog({ onOpenChange });
    await userEvent.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    unmount();

    const busy = vi.fn();
    dialog({ busy: true, onOpenChange: busy });
    await userEvent.keyboard("{Escape}");
    expect(busy).not.toHaveBeenCalled();
  });

  it("Escape with no onOpenChange is harmless", async () => {
    dialog({});
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("Cancel is an outline button of the default size", () => {
    dialog({});
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(cancel).toHaveClass("bg-card", "border-input", "min-h-12");
    expect(cancel).not.toHaveClass("bg-primary");
  });
});
