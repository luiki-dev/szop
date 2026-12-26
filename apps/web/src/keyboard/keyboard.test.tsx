// What is tested: the keyboard's listener on small pages made for it: a page
// with rows and controls, windows and menus of the house.
// Cases:
// - the screens
//   - KEY-1.1: G and a letter open a screen, and the letters show meanwhile
//   - KEY-1.1: G gives up on another key, after 3 s, and in a text
//   - KEY-1.1, KEY-1.7: G asks the question about unsaved text
// - moving
//   - KEY-1.2: arrows, J, K, Home and End move between the rows
//   - KEY-1.9: after the last row come the other controls
//   - KEY-1.5: → and ← open and close a category, with Shift all of them
//   - KEY-1.9: in a window the arrows reach every control
//   - KEY-1.9: passing a group of choices does not choose
//   - KEY-1.9: a field keeps the arrows it needs and lets the others go
// - KEY-1.6: Esc goes one level back at a time
// - KEY-1.7: Esc asks where a click would
// - shortcuts
//   - KEY-2.1: a shortcut clicks its control, and does nothing while it is off
//   - KEY-2.2: letters run the row's actions, and M lists them
//   - KEY-1.8: after a check the focus is on the next row, else the previous
//   - KEY-2.4: a letter chooses in an open menu
//   - KEY-2.3, KEY-2.4: a letter reaches into the screen's closed menu
//   - KEY-2.5: a field keeps its letters, and Esc leaves it
//   - KEY-2.6: a letter works on a Ukrainian layout
//   - KEY-2.7: a press with Ctrl, Alt or Meta is the browser's
// - one press, one action
//   - a held key acts once, also when a window opens under it
//   - a letter pressed while a window opens or closes is not the page's
//   - Enter on a button behind a window just opened does nothing
//   - Space on a control of its own is that control's only

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactNode } from "react";
import { createMemoryRouter, useBlocker } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Keyboard } from "./keyboard.tsx";
import { useRowActions } from "./row-actions.tsx";

function draw(page: ReactNode, path = "/lists/1") {
  const router = createMemoryRouter(
    [
      {
        path: "*",
        element: (
          <>
            <main tabIndex={-1}>{page}</main>
            <Keyboard />
          </>
        ),
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return { router, user: userEvent.setup() };
}

// user-event does not mark the presses of a held key as repeated.
const hold = (key: string, code: string) =>
  fireEvent.keyDown(document.activeElement ?? document.body, {
    key,
    code,
    repeat: true,
  });

const button = (name: string) => screen.getByRole("button", { name });

function Rows({
  names = ["Milk", "Bread", "Eggs"],
  ran = () => undefined,
  off = false,
}: {
  names?: string[];
  ran?: (what: string) => void;
  off?: boolean;
}) {
  const [left, setLeft] = useState(names);
  useRowActions((id) =>
    names.includes(id)
      ? [
          {
            id: "check",
            label: "To the cart",
            icon: null,
            leaves: true,
            run: () => {
              ran(`check ${id}`);
              setLeft((all) => all.filter((one) => one !== id));
            },
          },
          {
            id: "delete",
            label: "Remove",
            icon: null,
            off,
            run: (opener) => {
              ran(`delete ${id}, from ${opener.textContent}`);
            },
          },
        ]
      : undefined,
  );
  return (
    <ul>
      {left.map((name) => (
        <li key={name} data-row={name}>
          <button
            data-row-main
            onClick={() => {
              ran(`open ${name}`);
            }}
          >
            {name}
          </button>
          <button
            onClick={() => {
              ran(`tick ${name}`);
            }}
          >{`Tick ${name}`}</button>
        </li>
      ))}
    </ul>
  );
}

function Window({
  children,
  open: first = false,
}: {
  children: ReactNode;
  open?: boolean;
}) {
  const [open, setOpen] = useState(first);
  return (
    <>
      <button
        data-shortcut="create"
        onClick={() => {
          setOpen(true);
        }}
      >
        New
      </button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogTitle>The window</AlertDialogTitle>
          {children}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

describe("the screens", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["l", "/"],
    ["a", "/archive"],
    ["c", "/catalog"],
    ["u", "/units"],
    ["t", "/templates"],
    ["s", "/settings"],
    ["i", "/login"],
  ])("KEY-1.1: G and %s open %s", async (letter, path) => {
    const { router, user } = draw(null);
    await user.keyboard("g");
    expect(
      [...screen.getByRole("status").children].map((one) => one.textContent),
    ).toEqual([
      "L Lists",
      "A Archive",
      "C Catalog",
      "U Units",
      "T Templates",
      "S Settings",
      "I Log in",
    ]);
    await user.keyboard(letter);
    expect(router.state.location.pathname).toBe(path);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("KEY-1.1: G gives up on another key", async () => {
    const add = vi.fn();
    const { router, user } = draw(
      <button data-shortcut="create" onClick={add}>
        New
      </button>,
    );
    await user.keyboard("gn");
    expect(add).not.toHaveBeenCalled();
    await user.keyboard("l");
    expect(router.state.location.pathname).toBe("/lists/1");
    await user.keyboard("n");
    expect(add).toHaveBeenCalledOnce();
  });

  it("KEY-1.1: G gives up after 3 s", () => {
    vi.useFakeTimers();
    draw(null);
    fireEvent.keyDown(document.body, { key: "g", code: "KeyG" });
    act(() => {
      vi.advanceTimersByTime(2999);
    });
    expect(screen.getByRole("status")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("KEY-1.1, KEY-1.7: G asks the question about unsaved text", async () => {
    function Asking() {
      const blocker = useBlocker(true);
      return blocker.state === "blocked" && <p>Discard the changes?</p>;
    }
    const { router, user } = draw(<Asking />);
    await user.keyboard("gc");
    expect(await screen.findByText("Discard the changes?")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/lists/1");
  });
});

describe("moving", () => {
  it("KEY-1.2, KEY-1.3: the keys move the focus between the rows", async () => {
    const { user } = draw(<Rows />);
    await user.keyboard("{ArrowUp}");
    expect(document.body).toHaveFocus();
    for (const [key, name] of [
      ["{ArrowDown}", "Milk"],
      ["{ArrowDown}", "Bread"],
      ["j", "Eggs"],
      ["k", "Bread"],
      ["{ArrowUp}", "Milk"],
      ["{ArrowUp}", "Milk"],
      ["{End}", "Eggs"],
      ["{Home}", "Milk"],
      // A row of a page has no sideways.
      ["{ArrowRight}", "Milk"],
      ["{ArrowLeft}", "Milk"],
    ] as const) {
      await user.keyboard(key);
      expect(button(name), `after ${key}`).toHaveFocus();
    }
  });

  it("KEY-1.2: from a control inside a row the keys go on from that row", async () => {
    const { user } = draw(<Rows />);
    button("Tick Bread").focus();
    await user.keyboard("{ArrowDown}");
    expect(button("Eggs")).toHaveFocus();
  });

  it("KEY-1.9: after the last row come the controls without a shortcut", async () => {
    const { user } = draw(
      <>
        <button data-shortcut="create">New</button>
        <button>Print</button>
        <button disabled>Off</button>
        <button hidden>Hidden</button>
        <Rows />
        <a href="/about">About</a>
      </>,
    );
    await user.keyboard("{End}{ArrowDown}");
    expect(button("Print")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    const about = screen.getByRole("link", { name: "About" });
    expect(about).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(about).toHaveFocus();
    await user.keyboard("{ArrowLeft}{ArrowUp}");
    expect(button("Eggs")).toHaveFocus();
  });

  it("KEY-1.5: → and ← open and close a category, with Shift all of them", async () => {
    const all = vi.fn();
    function Tree() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button data-shortcut="expand-all" onClick={() => void all("expand")}>
            Expand all
          </button>
          <button
            data-shortcut="collapse-all"
            onClick={() => void all("collapse")}
          >
            Collapse all
          </button>
          <div data-row="1">
            <button
              data-row-main
              aria-expanded={open}
              onClick={() => {
                setOpen(!open);
              }}
            >
              Dairy
            </button>
          </div>
        </>
      );
    }
    const { user } = draw(<Tree />);
    await user.keyboard("{ArrowDown}{ArrowLeft}");
    expect(button("Dairy")).toHaveAttribute("aria-expanded", "false");
    await user.keyboard("{ArrowRight}");
    expect(button("Dairy")).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{ArrowRight}");
    expect(button("Dairy")).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{ArrowLeft}");
    expect(button("Dairy")).toHaveAttribute("aria-expanded", "false");
    await user.keyboard("{Shift>}{ArrowRight}{ArrowLeft}{/Shift}");
    expect(all.mock.calls).toEqual([["expand"], ["collapse"]]);
  });

  it("KEY-1.9: in a window the arrows reach every control, and none behind it", async () => {
    const { user } = draw(
      <>
        <Rows />
        <Window open>
          <button data-shortcut="add">Add</button>
          <button>Cancel</button>
        </Window>
      </>,
    );
    await waitFor(() => {
      expect(button("Add")).toHaveFocus();
    });
    await user.keyboard("{ArrowDown}");
    expect(button("Cancel")).toHaveFocus();
    await user.keyboard("{ArrowDown}{ArrowLeft}");
    expect(button("Add")).toHaveFocus();
    await user.keyboard("{End}");
    expect(button("Cancel")).toHaveFocus();
  });

  it("KEY-1.9: passing a group of choices does not choose; Space does", async () => {
    const { user } = draw(
      <>
        <button>Before</button>
        <label>
          <input type="radio" name="r" defaultChecked /> Light
        </label>
        <label>
          <input type="radio" name="r" /> Dark
        </label>
        <button>After</button>
      </>,
    );
    const [light, dark] = screen.getAllByRole("radio");
    button("Before").focus();
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(dark).toHaveFocus();
    expect(light).toBeChecked();
    await user.keyboard("{ArrowDown}");
    expect(button("After")).toHaveFocus();
    expect(light).toBeChecked();
    await user.keyboard("{ArrowUp} ");
    expect(dark).toBeChecked();
  });

  it.each([
    [
      "a text",
      <input key="1" defaultValue="ab" />,
      "{ArrowDown}",
      "{ArrowLeft}",
    ],
    [
      "a number, at its end",
      <input key="1" inputMode="decimal" defaultValue="12" />,
      "{ArrowRight}",
      "{ArrowLeft}",
    ],
    [
      "a list of choices",
      <select key="1">
        <option>One</option>
      </select>,
      "{ArrowRight}",
      "{ArrowDown}",
    ],
    [
      "a longer text, at its end",
      <textarea key="1" defaultValue="ab" />,
      "{ArrowDown}",
      "{ArrowUp}",
    ],
  ])(
    "KEY-1.9: %s lets one arrow go and keeps another",
    async (_name, field, goes, stays) => {
      const { user } = draw(
        <>
          <button>Before</button>
          {field}
          <button>After</button>
        </>,
      );
      const control = button("Before").nextElementSibling as HTMLElement;
      control.focus();
      if ("setSelectionRange" in control)
        (control as HTMLInputElement).setSelectionRange(2, 2);
      await user.keyboard(stays);
      expect(control).toHaveFocus();
      if ("setSelectionRange" in control)
        (control as HTMLInputElement).setSelectionRange(2, 2);
      await user.keyboard(goes);
      expect(button("After")).toHaveFocus();
    },
  );

  it("KEY-1.9: an open list of suggestions keeps ↑ and ↓", async () => {
    const { user } = draw(
      <>
        <input aria-expanded="true" role="combobox" aria-controls="x" />
        <button>After</button>
      </>,
    );
    screen.getByRole("combobox").focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("combobox")).toHaveFocus();
  });
});

describe("Esc", () => {
  it("KEY-1.6: it goes one level back at a time: the window, the field, the page", async () => {
    const back = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="back" onClick={back}>
          Back
        </button>
        <div data-row="1">
          <button data-row-main>Milk</button>
          <input aria-label="Quantity" />
        </div>
        <input aria-label="Name" />
        <Window>
          <button>Cancel</button>
        </Window>
      </>,
    );
    screen.getByLabelText("Quantity").focus();
    await user.keyboard("{Escape}");
    expect(button("Milk")).toHaveFocus();
    screen.getByLabelText("Name").focus();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("main")).toHaveFocus();
    await user.keyboard("n");
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(back).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(back).toHaveBeenCalledOnce();
  });

  it("KEY-1.7: a click back that asks, asks for Esc too", async () => {
    function Asking() {
      const [asked, setAsked] = useState(false);
      return asked ? (
        <p>Discard the changes?</p>
      ) : (
        <button
          data-shortcut="back"
          onClick={() => {
            setAsked(true);
          }}
        >
          Back
        </button>
      );
    }
    const { user } = draw(<Asking />);
    await user.keyboard("{Escape}");
    expect(screen.getByText("Discard the changes?")).toBeInTheDocument();
  });
});

describe("shortcuts", () => {
  it("KEY-2.1: a shortcut clicks its control, and does nothing while it is off", async () => {
    const add = vi.fn();
    const browse = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="create" onClick={add}>
          New
        </button>
        <button data-shortcut="browse" disabled onClick={browse}>
          Catalog
        </button>
        <input data-shortcut="search" aria-label="Search" />
      </>,
    );
    await user.keyboard("nc");
    expect(add).toHaveBeenCalledOnce();
    expect(browse).not.toHaveBeenCalled();
    await user.keyboard("/");
    expect(screen.getByLabelText("Search")).toHaveFocus();
    expect(screen.getByLabelText("Search")).toHaveValue("");
  });

  it("KEY-2.2: letters run the row's actions, and do nothing while one is off", async () => {
    const ran = vi.fn();
    const deletePage = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="delete" onClick={deletePage}>
          Delete the list
        </button>
        <Rows ran={ran} />
      </>,
    );
    await user.keyboard("{ArrowDown}d");
    expect(ran.mock.calls).toEqual([["delete Milk, from Milk"]]);
    expect(deletePage).not.toHaveBeenCalled();
  });

  it("KEY-2.1: a row's action that is off is not the page's instead", async () => {
    const ran = vi.fn();
    const deletePage = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="delete" onClick={deletePage}>
          Delete the list
        </button>
        <Rows ran={ran} off />
      </>,
    );
    await user.keyboard("{ArrowDown}d");
    expect(ran).not.toHaveBeenCalled();
    expect(deletePage).not.toHaveBeenCalled();
  });

  it("KEY-2.2, KEY-2.4: M lists the row's actions, and a letter chooses one", async () => {
    const ran = vi.fn();
    const { user } = draw(<Rows ran={ran} />);
    await user.keyboard("{ArrowDown}m");
    const entry = await screen.findByRole("menuitem", { name: "Remove" });
    expect(entry).toHaveAttribute("aria-keyshortcuts", "D");
    await user.keyboard("d");
    await waitFor(() => {
      expect(ran.mock.calls).toEqual([["delete Milk, from Milk"]]);
    });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(button("Milk")).toHaveFocus();
  });

  it("KEY-2.2: Esc closes the row's menu and leaves the focus on the row", async () => {
    const ran = vi.fn();
    const { user } = draw(<Rows ran={ran} />);
    await user.keyboard("{ArrowDown}{ArrowDown}m");
    await screen.findByRole("menu");
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
    expect(button("Bread")).toHaveFocus();
    expect(ran).not.toHaveBeenCalled();
  });

  it("KEY-1.8: after a check the focus is on the next row, else the previous, else the page", async () => {
    const ran = vi.fn();
    const { user } = draw(<Rows ran={ran} />);
    await user.keyboard("{ArrowDown}{ArrowDown} ");
    expect(button("Eggs")).toHaveFocus();
    await user.keyboard(" ");
    expect(button("Milk")).toHaveFocus();
    await user.keyboard(" ");
    expect(screen.getByRole("main")).toHaveFocus();
    expect(ran.mock.calls).toEqual([
      ["check Bread"],
      ["check Eggs"],
      ["check Milk"],
    ]);
  });

  it("KEY-2.2: Space opens a row that is a link", async () => {
    const open = vi.fn((event: React.MouseEvent) => {
      event.preventDefault();
    });
    const { user } = draw(
      <div data-row="1">
        <a data-row-main href="/lists/1" onClick={open}>
          Groceries
        </a>
      </div>,
    );
    await user.keyboard("{ArrowDown} ");
    expect(open).toHaveBeenCalledOnce();
  });

  it("KEY-2.3, KEY-2.4: a letter reaches into the screen's closed menu, and chooses in it once open", async () => {
    const rename = vi.fn();
    const { user } = draw(
      <DropdownMenu>
        <DropdownMenuTrigger data-shortcut="screen-menu">
          Actions
        </DropdownMenuTrigger>
        <DropdownMenuContent keepMounted data-screen-menu>
          <DropdownMenuItem shortcut="rename" onClick={rename}>
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem shortcut="delete" disabled onClick={rename}>
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    await user.keyboard("d");
    expect(rename).not.toHaveBeenCalled();
    await user.keyboard("r");
    expect(rename).toHaveBeenCalledOnce();
    await user.keyboard("{Shift>}m{/Shift}");
    expect(await screen.findByRole("menu")).toBeVisible();
    await user.keyboard("r");
    expect(rename).toHaveBeenCalledTimes(2);
    await waitFor(() => {
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
  });

  it("KEY-2.5: a field keeps its letters", async () => {
    const add = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="create" onClick={add}>
          New
        </button>
        <input aria-label="Name" />
      </>,
    );
    await user.click(screen.getByLabelText("Name"));
    await user.keyboard("gn /?");
    expect(screen.getByLabelText("Name")).toHaveValue("gn /?");
    expect(add).not.toHaveBeenCalled();
    await user.keyboard("{Escape}n");
    expect(add).toHaveBeenCalledOnce();
  });

  it("KEY-2.6: a letter works on a Ukrainian layout", () => {
    const add = vi.fn();
    draw(
      <button data-shortcut="create" onClick={add}>
        New
      </button>,
    );
    fireEvent.keyDown(document.body, { key: "т", code: "KeyN" });
    expect(add).toHaveBeenCalledOnce();
  });

  it.each(["ctrlKey", "altKey", "metaKey"])(
    "KEY-2.7: a press with %s is the browser's",
    (modifier) => {
      const add = vi.fn();
      draw(
        <>
          <button data-shortcut="create" onClick={add}>
            New
          </button>
          <Rows />
        </>,
      );
      for (const press of [
        { key: "n", code: "KeyN" },
        { key: "ArrowDown", code: "ArrowDown" },
      ])
        // false: a listener called preventDefault.
        expect(
          fireEvent.keyDown(document.body, { ...press, [modifier]: true }),
        ).toBe(true);
      expect(add).not.toHaveBeenCalled();
      expect(document.body).toHaveFocus();
    },
  );
});

describe("one press, one action", () => {
  it("a held key acts once, also when a window opens under it", async () => {
    const inside = vi.fn();
    const { user } = draw(
      <Window>
        <input data-shortcut="create" aria-label="Name" onClick={inside} />
      </Window>,
    );
    await user.keyboard("{n>}");
    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toHaveFocus();
    });
    // false: the letter does not reach the field.
    expect(hold("n", "KeyN")).toBe(false);
    await user.keyboard("{/n}n");
    expect(screen.getByLabelText("Name")).toHaveValue("n");
  });

  it("a held Esc closes the window and does not leave the page too", async () => {
    const back = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="back" onClick={back}>
          Back
        </button>
        <Window open>
          <button>Cancel</button>
        </Window>
      </>,
    );
    await waitFor(() => {
      expect(button("Cancel")).toHaveFocus();
    });
    await user.keyboard("{Escape>}");
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    hold("Escape", "Escape");
    expect(back).not.toHaveBeenCalled();
  });

  it("a letter pressed while a window opens or closes is not the page's", async () => {
    const add = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="add" onClick={add}>
          Add
        </button>
        <Window>
          <button>Cancel</button>
        </Window>
      </>,
    );
    fireEvent.keyDown(document.body, { key: "n", code: "KeyN" });
    fireEvent.keyDown(document.body, { key: "a", code: "KeyA" });
    expect(add).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(button("Cancel")).toHaveFocus();
    });
    const inside = button("Cancel");
    // Closing: Base UI marks it, and takes it away once it has faded out.
    inside.closest("[data-open]")?.setAttribute("data-closed", "");
    inside.closest("[data-open]")?.removeAttribute("data-open");
    fireEvent.keyDown(inside, { key: "a", code: "KeyA" });
    expect(add).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
  });

  it("Enter on a button behind a window just opened does nothing", () => {
    const print = vi.fn();
    draw(
      <>
        <button onKeyDown={print}>Print</button>
        <Window>
          <button>Cancel</button>
        </Window>
      </>,
    );
    button("Print").focus();
    fireEvent.keyDown(button("Print"), { key: "n", code: "KeyN" });
    print.mockClear();
    expect(
      fireEvent.keyDown(screen.getByText("Print"), {
        key: "Enter",
        code: "Enter",
      }),
    ).toBe(false);
    expect(print).not.toHaveBeenCalled();
  });

  it("Space on a control of its own is that control's only", async () => {
    const ran = vi.fn();
    const { user } = draw(<Rows ran={ran} />);
    button("Tick Milk").focus();
    await user.keyboard(" ");
    expect(ran.mock.calls).toEqual([["tick Milk"]]);
  });
});
