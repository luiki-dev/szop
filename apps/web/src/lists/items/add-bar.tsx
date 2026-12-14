// Purpose: the field that adds items to a list.
// Logic: checks the name, gives each item its own ID, and puts the name back
// with the reason when the server refuses it because of a limit. It suggests
// catalog products for the typed text; a picked one, or one named in full, is
// added with its category, unit and price, and then the field asks for its
// quantity. It also tells the page when the name's or the quantity's field has
// the focus, and waits for the end of a tap before it says the focus is gone.
// Exports: `AddBar`, for the list page.

import { Autocomplete } from "@base-ui/react/autocomplete";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { flushSync } from "react-dom";
import {
  itemLimits,
  itemNameSchema,
  uuidv7,
  type CatalogProduct,
  type CatalogResponse,
  type CreateItem,
  type ListItem,
} from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { FormField } from "@/components/ui/form-field.tsx";
import { pluralize } from "../../catalog/tree.ts";
import { findProduct } from "../../catalog/use-products.ts";
import { useAskQuantity } from "../../shell/ask-quantity.ts";
import { useAddItem, useUpdateItem } from "../use-items.ts";
import { itemFormSchema } from "./item-form.ts";
import { suggest } from "./suggest.ts";
import { Suggestions } from "./suggestions.tsx";

// The one thing that stands above the field.
type AddBarPanel =
  | { kind: "none" }
  | { kind: "refusal"; message: string }
  | {
      kind: "suggestions";
      products: CatalogProduct[];
      catalog: CatalogResponse;
    };

type PickedItem = Pick<ListItem, "id" | "name" | "unitId">;

// What the bar asks for. `shown`: the picked item has been on the list, so
// its absence means it was removed, not that it is still on its way.
type AddBarStep =
  { kind: "name" } | { kind: "quantity"; item: PickedItem; shown: boolean };

// The Enter that ends a composition (an accent, a word in another script) is
// not an answer.
function endsComposition(event: KeyboardEvent): boolean {
  if (event.key !== "Enter") return false;
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- Safari gives no other sign
  return event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229;
}

// A tap on the page blurs the field before its click: on a mouse at
// pointerdown, on a touch screen at the compatibility mousedown after
// pointerup. The haul must not unfold under the finger before the click, or
// the click lands elsewhere. So a blur right after a pointerdown unfolds after
// the click instead, unless the focus comes back first. shortcut: a press held
// over 1 s unfolds mid-tap; the fallback timer also covers a pointer that never
// clicks.
const TAP_MS = 500;
const GIVE_UP_MS = 1000;

function useUnfoldAfterTap(onFocusChange: (focused: boolean) => void) {
  const lastDown = useRef(-Infinity);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => {
    const down = () => {
      lastDown.current = performance.now();
    };
    // A key (Tab) moving the focus is not a tap.
    const key = () => {
      lastDown.current = -Infinity;
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("keydown", key, true);
      cancel.current?.();
    };
  }, []);
  return (focused: boolean) => {
    cancel.current?.();
    if (focused) {
      onFocusChange(true);
      return;
    }
    if (performance.now() - lastDown.current > TAP_MS) {
      onFocusChange(false);
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      window.removeEventListener("click", done, true);
      window.removeEventListener("pointercancel", done, true);
      clearTimeout(timer);
      cancel.current = null;
    };
    const done = () => {
      stop();
      // The click's own handlers run first; unfold after them.
      timer = setTimeout(() => {
        onFocusChange(false);
      }, 0);
      cancel.current = () => {
        clearTimeout(timer);
      };
    };
    window.addEventListener("click", done, true);
    window.addEventListener("pointercancel", done, true);
    timer = setTimeout(done, GIVE_UP_MS);
    cancel.current = stop;
  };
}

// The second step after a pick: the item is already on the list, and its
// quantity is a later change of it, sent after the add (one mutation scope).
function QuantityStep({
  listId,
  item,
  unitName,
  onFocusChange,
  onDone,
}: {
  listId: string;
  item: PickedItem;
  unitName: string | undefined;
  onFocusChange: (focused: boolean) => void;
  onDone: () => void;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const update = useUpdateItem(listId, item.id);
  // Leaving saves at once, but the step stays until the tap ends: an answer
  // given again in between is not sent again.
  const sent = useRef<number>(undefined);
  const save = (quantity: number | null) => {
    if (quantity === null || quantity === sent.current) return;
    sent.current = quantity;
    update.mutate({ quantity });
  };
  const described = [unitName && `${id}-unit`, error && `${id}-error`]
    .filter(Boolean)
    .join(" ");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const quantity = itemFormSchema.shape.quantity.safeParse(text);
        if (!quantity.success) {
          setError(quantity.error.issues[0]?.message);
          return;
        }
        save(quantity.data);
        onDone();
      }}
      onFocus={() => {
        onFocusChange(true);
      }}
      onBlur={(event) => {
        // From the field to Done and back is not leaving.
        if (event.currentTarget.contains(event.relatedTarget)) return;
        const quantity = itemFormSchema.shape.quantity.safeParse(text);
        if (quantity.success) save(quantity.data);
        onFocusChange(false);
      }}
    >
      <FormField
        label={`Quantity of ${item.name} (optional)`}
        htmlFor={id}
        error={error}
      >
        <div className="flex gap-2">
          <div className="flex h-12 min-w-0 flex-1 items-center rounded-control border-2 border-input bg-card focus-within:ring-3 focus-within:ring-ring has-aria-invalid:border-destructive">
            <input
              id={id}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setError(undefined);
              }}
              onKeyDown={(event) => {
                if (endsComposition(event)) event.preventDefault();
              }}
              autoFocus
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={!!error}
              aria-describedby={described || undefined}
              className="h-full min-w-0 flex-1 bg-transparent px-3 outline-none"
            />
            {unitName && (
              <span
                id={`${id}-unit`}
                className="max-w-1/2 truncate pr-3 text-muted-foreground"
              >
                {unitName}
              </span>
            )}
          </div>
          <Button
            type="submit"
            className="h-12 px-5"
            onMouseDown={(event) => {
              event.preventDefault();
            }}
          >
            Done
          </Button>
        </div>
      </FormField>
    </form>
  );
}

// The add bar: a band in the page color; the list page pins it, with the haul
// under it, to the bottom of the column (ITM-2). The next item's ID is made up
// front and renewed after each add, so every add is its own mutation scope.
// An empty name adds nothing, with no message (LIM-2.2: the field's maxLength
// keeps the name short).
export function AddBar({
  listId,
  listName,
  catalog,
  items,
  onFocusChange,
}: {
  listId: string;
  listName: string;
  // Without a catalog the field only adds what is typed.
  catalog: CatalogResponse | undefined;
  items: ListItem[] | undefined;
  onFocusChange: (focused: boolean) => void;
}) {
  const [nextId, setNextId] = useState(uuidv7);
  const [text, setText] = useState("");
  const [step, setStep] = useState<AddBarStep>({ kind: "name" });
  // The name's field or the quantity's has the focus.
  const [focused, setFocused] = useState(false);
  // Esc closed the suggestions; the next change of the text opens them.
  const [closed, setClosed] = useState(false);
  // The quota's refusal of an add: stays until the name changes or an item is
  // added, so it explains the name put back in the field.
  const [refusal, setRefusal] = useState<string>();
  const refusalId = useId();
  const askQuantity = useAskQuantity();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // The answer may come after the bar is gone (false: the toast speaks) and
  // after the person typed another name (which stays).
  const add = useAddItem(
    listId,
    nextId,
    (name, message) => {
      if (!mounted.current) return false;
      setRefusal(message);
      setText((current) => (current === "" ? name : current));
      return true;
    },
    () => {
      setStep((current) =>
        current.kind === "quantity" && current.item.id === nextId
          ? { kind: "name" }
          : current,
      );
    },
  );
  // Leaving the quantity ends its step.
  const reportFocus = useUnfoldAfterTap((has) => {
    setFocused(has);
    if (!has) setStep({ kind: "name" });
    onFocusChange(has);
  });

  if (step.kind === "quantity") {
    const onList = items?.some((item) => item.id === step.item.id) ?? false;
    if (onList && !step.shown) setStep({ ...step, shown: true });
    if (!onList && step.shown) setStep({ kind: "name" });
  }

  // The best one lowest, nearest the field.
  const products = useMemo(
    () => (catalog ? suggest(catalog, text).toReversed() : []),
    [catalog, text],
  );
  const panel: AddBarPanel = refusal
    ? { kind: "refusal", message: refusal }
    : catalog && focused && !closed && products.length > 0
      ? { kind: "suggestions", products, catalog }
      : { kind: "none" };
  const suggested = panel.kind === "suggestions" ? panel.products : [];

  // Base UI keeps the highlight by its place, so rows that moved under it (the
  // catalog came in again) would make Enter add another product. It has no call
  // to clear it, but drops it, and its hold on the rows, when its items are
  // gone: hold them back for the one commit that changes the rows, then mount
  // the rows again, all before the browser draws.
  const rows = suggested.map((product) => product.id).join();
  const [settledRows, setSettledRows] = useState(rows);
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the commit without items is the point
    setSettledRows(rows);
  }, [rows]);

  const changeText = (value: string) => {
    setText(value);
    setClosed(false);
    setRefusal(undefined);
  };
  const addItem = (fields: Omit<CreateItem, "id">, next: AddBarStep) => {
    add.mutate(fields);
    // Detach the pending add: the observer copies new options onto a mutation
    // it still observes, which would send this add with the next add's ID.
    add.reset();
    // At once: a phone keeps its keyboard only when the focus moves within
    // the tap or the key press.
    flushSync(() => {
      setNextId(uuidv7());
      changeText("");
      setStep(next);
    });
  };
  const pick = ({ name, categoryId, unitId, price }: CatalogProduct) => {
    addItem(
      { name, categoryId, unitId, price },
      askQuantity
        ? { kind: "quantity", item: { id: nextId, name, unitId }, shown: false }
        : { kind: "name" },
    );
  };
  const submit = () => {
    const name = itemNameSchema.safeParse(text);
    if (!name.success) return;
    const product = catalog && findProduct(catalog, name.data);
    if (product) pick(product);
    else addItem({ name: name.data }, { kind: "name" });
  };
  return (
    <div className="flex flex-col gap-2 rounded-t-surface border-t border-border bg-background px-4 py-3 shadow-bar md:px-6">
      {panel.kind === "refusal" && (
        <FormError id={refusalId} focus={false}>
          {panel.message}
        </FormError>
      )}
      {step.kind === "quantity" ? (
        <QuantityStep
          key={step.item.id}
          listId={listId}
          item={step.item}
          unitName={
            catalog?.units.find((unit) => unit.id === step.item.unitId)?.name
          }
          onFocusChange={reportFocus}
          onDone={() => {
            flushSync(() => {
              setStep({ kind: "name" });
            });
          }}
        />
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          className="flex flex-col gap-2"
        >
          <Autocomplete.Root
            inline
            open
            mode="none"
            items={rows === settledRows ? suggested : []}
            itemToStringValue={(product: CatalogProduct) => product.name}
            // Enter picks only what the arrows chose, never what the mouse is on.
            highlightItemOnHover={false}
            value={text}
            onValueChange={changeText}
          >
            <Autocomplete.Status className="sr-only">
              {suggested.length > 0 &&
                pluralize(suggested.length, "suggestion", "suggestions")}
            </Autocomplete.Status>
            {panel.kind === "suggestions" && (
              <Suggestions
                key={settledRows}
                products={panel.products}
                query={text}
                catalog={panel.catalog}
                onPick={pick}
              />
            )}
            <div className="flex gap-2">
              <Autocomplete.Input
                name="item"
                aria-expanded={suggested.length > 0}
                aria-describedby={refusal ? refusalId : undefined}
                // Back from the quantity by Enter or Done, not by leaving it.
                autoFocus={focused}
                onFocus={() => {
                  reportFocus(true);
                }}
                onBlur={() => {
                  reportFocus(false);
                }}
                onKeyDown={(event) => {
                  if (endsComposition(event)) {
                    event.preventDefault();
                    event.preventBaseUIHandler();
                  }
                  // Base UI would empty the field.
                  if (event.key === "Escape") {
                    event.preventBaseUIHandler();
                    setClosed(true);
                  }
                }}
                maxLength={itemLimits.name}
                data-add-bar
                // The password managers skip the field (#434).
                data-1p-ignore
                data-lpignore="true"
                data-bwignore
                data-form-type="other"
                placeholder="+ Add item"
                aria-label={`Add an item to ${listName}`}
                autoComplete="off"
                // Base UI turns these off; a list's items are plain words.
                autoCapitalize="sentences"
                autoCorrect="on"
                spellCheck
                className="h-12 min-w-0 flex-1 rounded-control border-2 border-input bg-card px-3 outline-none focus:ring-3 focus:ring-ring"
              />
              {/* Pressing Add must not take the focus from the field: on a phone the
          keyboard stays open. */}
              <Button
                type="submit"
                className="h-12 px-5"
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
              >
                Add
              </Button>
            </div>
          </Autocomplete.Root>
        </form>
      )}
    </div>
  );
}
