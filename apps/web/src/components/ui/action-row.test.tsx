// What is tested: the order and the width of the buttons that end a form or a
// dialog.
//
// Cases:
// - ActionRow:
//   - ActionRow stacks the main button above Cancel on a phone
//   - ActionRow puts Cancel before the main button and the side action first on
//     a desktop
//   - ActionRow gives a phone's buttons their own full width, and a desktop's
//     none
//   - ActionRow without a side action draws no slot for it

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./button.tsx";
import { desktopQuery } from "../../shell/use-media-query.ts";
import { stubMatchMedia } from "../../test/match-media.ts";
import { ActionRow } from "./action-row.tsx";

const row = () => (
  <ActionRow
    primary={<button>Save</button>}
    cancel={<button>Cancel</button>}
    side={<button>Remove item</button>}
  />
);
const order = () =>
  screen.getAllByRole("button").map((button) => button.textContent);

describe("ActionRow", () => {
  it("ActionRow stacks the main button above Cancel on a phone", () => {
    render(row());
    expect(order()).toEqual(["Save", "Cancel", "Remove item"]);
  });

  it("ActionRow puts Cancel before the main button and the side action first on a desktop", () => {
    stubMatchMedia({ [desktopQuery]: true });
    render(row());
    expect(order()).toEqual(["Remove item", "Cancel", "Save"]);
  });

  it("ActionRow gives a phone's buttons their own full width, and a desktop's none", () => {
    const { unmount } = render(
      <ActionRow primary={<Button busy>Delete</Button>} />,
    );
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass(
      "w-full",
    );
    unmount();
    stubMatchMedia({ [desktopQuery]: true });
    render(<ActionRow primary={<Button busy>Delete</Button>} />);
    expect(screen.getByRole("button", { name: "Delete" })).not.toHaveClass(
      "w-full",
    );
  });

  it("ActionRow without a side action draws no slot for it", () => {
    const { container, unmount } = render(
      <ActionRow primary={<button>Save</button>} />,
    );
    expect(container.firstElementChild?.children).toHaveLength(1);
    unmount();
    stubMatchMedia({ [desktopQuery]: true });
    const desktop = render(<ActionRow primary={<button>Save</button>} />);
    expect(desktop.container.firstElementChild?.children).toHaveLength(1);
  });
});
