// Purpose: the field that adds items to a list.
// Logic: checks the name, gives each item its own ID, and puts the name back
// with the reason when the server refuses it because of a limit. It suggests
// catalog products for the typed text; a picked one, or one named in full, is
// added with its category, unit and price, and then the field asks for its
// quantity. On somebody else's list, what comes from my catalog takes the
// owner's category and unit of the same name, and a price goes along only in the
// same currency. When the thing is already on the list or in the haul, it first asks
// whether to increase that item or add another; it stays up for a moment
// after an increase, so a second press does nothing. After a name the catalog
// lacks is added, it offers to save it to the catalog, and a saved product's
// category, unit and price go to the item. A button beside the field opens the
// catalog browser; text typed in the field is dropped then, since nothing is
// saved before Add; while a change holds the screen the button looks and acts
// disabled. It also tells the page when the name's field, the
// question, the offer or the quantity's field has the focus, and waits for the
// end of a tap before it says the focus is gone. Offline, nothing is added or
// saved: the typed text and the quantity stay, and so does the quantity's step.
// The catalog button is left out for a template (the browser adds to lists).
// Exports: `AddBar`, for the list page and the template editor.

import { Trans } from "@lingui/react/macro";
import { isTemplateOwner } from "../../api/client.ts";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { plural, t } from "@lingui/core/macro";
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
  increased,
  itemLimits,
  itemNameSchema,
  sameNameKey,
  stepOf,
  unitText,
  uuidv7,
  type CatalogProduct,
  type CatalogResponse,
  type CreateItem,
  type ListItem,
  type ListWithItems,
  type UpdateItem,
} from "@szop/shared";
import { formatQuantity } from "../../i18n/format.ts";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { ListTree } from "lucide-react";
import { Link } from "react-router";
import { useIsMutating, useQueryClient } from "@tanstack/react-query";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { FormField, noPasswordManager } from "@/components/ui/form-field.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { ProductForm } from "../../catalog/product-form.tsx";
import { findProduct } from "../../catalog/use-products.ts";
import { useAskQuantity } from "../../shell/ask-quantity.ts";
import { holdsScreen } from "../../shell/holds-screen.ts";
import { useOnline } from "../../shell/use-online.ts";
import { useAddItem, useIncreaseItem, useUpdateItem } from "../use-items.ts";
import { BarPanel } from "./bar-panel.tsx";
import { findDuplicate } from "./find-duplicate.ts";
import { itemFormSchema } from "./item-form.ts";
import { ontoList, type ListCatalog } from "./onto-list.ts";
import { suggest } from "./suggest.ts";
import { Suggestions } from "./suggestions.tsx";

// The one thing that stands above the field.
type AddBarPanel =
  | { kind: "none" }
  | { kind: "refusal"; message: string }
  | { kind: "question"; item: ListItem }
  | { kind: "offer"; offer: Offer }
  | {
      kind: "suggestions";
      products: CatalogProduct[];
      catalog: CatalogResponse;
    };

// What the duplicate question is about: the item already there, and what "Add
// separately" adds (a product, or the typed name alone).
interface Question {
  itemId: string;
  name: string;
  product: CatalogProduct | undefined;
}

// The "Save to catalog" offer: the item added, and its name as added. `shown`:
// the item has been on the list, so its absence means it was removed, not that
// it is still on its way.
interface Offer {
  itemId: string;
  name: string;
  shown: boolean;
}

type PickedItem = Pick<ListItem, "id" | "name" | "unitId">;

// What the bar asks for. `shown`: the picked item has been on the list, so
// its absence means it was removed, not that it is still on its way.
type AddBarStep =
  { kind: "name" } | { kind: "quantity"; item: PickedItem; shown: boolean };

// Stryker disable next-line ObjectLiteral,StringLiteral: only "quantity" is ever compared, so any other value is this step
const nameStep: AddBarStep = { kind: "name" };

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
// quantity is a later change of it, sent after the add (one mutation scope per list).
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
  const online = useOnline();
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
          // Stryker disable next-line OptionalChaining: a failed parse always has an issue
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
        // The gate no `disabled` can stop.
        if (online && quantity.success) save(quantity.data);
        onFocusChange(false);
      }}
    >
      <FormField
        label={t`Quantity of ${{ name: item.name }} (optional)`}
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
            disabled={!online}
            className="h-12 px-5"
            onMouseDown={(event) => {
              event.preventDefault();
            }}
          >
            {t`Done`}
          </Button>
        </div>
      </FormField>
    </form>
  );
}

// How long the question stays up after the press on "Increase": the second press
// of a double click or tap must land on this panel, where it does nothing, and
// not on the page behind it.
const SETTLE_MS = 500;

// The duplicate question (ITM-4). It is drawn from the item as it is now, so
// another device's change shows in it. The focus stays in the field, which the
// text is tied to with `textId`, and role="alert" announces it.
function DuplicateQuestion({
  listId,
  item,
  units,
  textId,
  onAddSeparately,
  onIncreased,
  onClose,
}: {
  listId: string;
  item: ListItem;
  units: CatalogResponse["units"];
  textId: string;
  onAddSeparately: () => void;
  onIncreased: () => void;
  onClose: () => void;
}) {
  const increase = useIncreaseItem(listId, item.id);
  // What the button said when it was pressed. Only that press counts, and the
  // button keeps its words until the question closes.
  const online = useOnline();
  const [pressed, setPressed] = useState<string>();
  const unitName = unitText(
    item,
    new Map(units.map((unit) => [unit.id, unit.name])),
  );
  const amount = (quantity: number) =>
    [formatQuantity(quantity), unitName].filter(Boolean).join(" ");
  const { name } = item;
  const held = item.quantity === null ? "" : ` (${amount(item.quantity)})`;
  const step = stepOf(item.unitId, units);
  const next = increased(item.quantity, step);
  const label = t`Increase to ${{ amount: amount(next) }}`;
  // Until the catalog brings its unit, the step is a guess.
  const unitKnown =
    item.unitId === null || units.some((unit) => unit.id === item.unitId);
  const separately = (
    <Button variant="outline" disabled={!online} onClick={onAddSeparately}>
      {t`Add separately`}
    </Button>
  );
  return (
    <BarPanel
      onClose={onClose}
      actions={
        !pressed && (next > itemLimits.quantity.max || !unitKnown) ? (
          <ActionRow primary={separately} />
        ) : (
          <ActionRow
            primary={
              <Button
                disabled={!online}
                onClick={() => {
                  if (pressed) return;
                  setPressed(label);
                  increase.mutate(step);
                  onIncreased();
                }}
              >
                {pressed ?? label}
              </Button>
            }
            cancel={separately}
          />
        )
      }
    >
      <p id={textId} role="alert">
        {item.checkedAt ? (
          <Trans>
            <b>{name}</b> is already in the cart{held}.
          </Trans>
        ) : (
          <Trans>
            <b>{name}</b> is already on the list{held}.
          </Trans>
        )}
      </p>
    </BarPanel>
  );
}

// The offer to save the name just added (ITM-3.1). Like the question, the
// focus stays in the field, which the text is tied to with `textId`, and
// role="alert" announces it.
function SaveOffer({
  name,
  textId,
  onSave,
  onClose,
}: {
  name: string;
  textId: string;
  onSave: (keyboard: boolean) => void;
  onClose: () => void;
}) {
  const online = useOnline();
  return (
    <BarPanel onClose={onClose}>
      <p id={textId} role="alert" className="inline">
        <Trans>
          <b>{name}</b> isn&apos;t in your catalog.
        </Trans>
      </p>{" "}
      <TextAction
        disabled={!online}
        onClick={(event) => {
          onSave(event.detail === 0);
        }}
      >
        {t`Save to catalog`}
      </TextAction>
    </BarPanel>
  );
}

// The product form over the page, for the offer. A saved product's category,
// unit and price, those filled in and as the list takes them, go to the item as
// one change, if it is still on the list or in the haul; what is empty leaves
// the item's own value alone. The item's name stays as typed.
function OfferForm({
  listId,
  list,
  itemId,
  name,
  field,
  keyboard,
  onSaved,
  onClose,
}: {
  listId: string;
  list: ListCatalog;
  itemId: string;
  name: string;
  field: HTMLElement | null;
  keyboard: boolean;
  onSaved: () => void;
  onClose: () => void;
}) {
  const update = useUpdateItem(listId, itemId);
  const queryClient = useQueryClient();
  return (
    <ProductForm
      initialName={name}
      opener={field}
      ringOnClose={keyboard}
      onSaved={(product) => {
        onSaved();
        // From the cache at this moment: the bar may be gone by now.
        const items = queryClient.getQueryData<Partial<ListWithItems>>([
          "lists",
          listId,
        ])?.items;
        const own = queryClient.getQueryData<CatalogResponse>(["catalog"]);
        if (!own || !items?.some((item) => item.id === itemId)) return;
        const { categoryId, unitId, price } = ontoList(product, own, list);
        const changes: UpdateItem = {
          ...(categoryId !== null && { categoryId }),
          ...(unitId !== null && { unitId }),
          ...(price !== null && { price }),
        };
        if (Object.keys(changes).length > 0) update.mutate(changes);
      }}
      // It is mounted open, so the only change is its closing.
      onOpenChange={onClose}
    />
  );
}

// The add bar: a band in the page color; the list page pins it, with the haul
// under it, to the bottom of the column (ITM-2). The next item's ID is made up
// front and renewed after each add, so every add is its own item in the list's one queue.
// An empty name adds nothing, with no message (LIM-2.2: the field's maxLength
// keeps the name short).
export function AddBar({
  listId,
  listName,
  catalog,
  list,
  items,
  onFocusChange,
}: {
  listId: string;
  listName: string;
  // Mine. Without it the field only adds what is typed.
  catalog: CatalogResponse | undefined;
  list: ListCatalog;
  items: ListItem[] | undefined;
  onFocusChange: (focused: boolean) => void;
}) {
  const [nextId, setNextId] = useState(uuidv7);
  const [text, setText] = useState("");
  const [step, setStep] = useState<AddBarStep>(nameStep);
  const [question, setQuestion] = useState<Question>();
  const field = useRef<HTMLInputElement>(null);
  const focusField = () => {
    // Stryker disable next-line OptionalChaining: the field is there whenever this is called
    field.current?.focus();
  };
  const aboveField = useRef<HTMLDivElement>(null);
  const catalogLink = useRef<HTMLAnchorElement>(null);
  // The shell holds every navigation then, so the link says so, as ← does.
  const busy = useIsMutating({ predicate: holdsScreen }) > 0;
  // The name's field, the question or the quantity's field has the focus.
  const [focused, setFocused] = useState(false);
  // Esc closed the suggestions; the next change of the text opens them.
  const [closed, setClosed] = useState(false);
  // The quota's refusal of an add: stays until the name changes, an item is
  // added or the question opens, so it explains the name put back in the field.
  const [refusal, setRefusal] = useState<string>();
  const [offer, setOffer] = useState<Offer>();
  // The product form of the offer is open; its item and what opened it.
  const [saving, setSaving] = useState<{
    itemId: string;
    name: string;
    field: HTMLElement | null;
    keyboard: boolean;
  }>();
  // The form takes the focus from the bar, which stays as it is.
  const formOpen = useRef(false);
  const panelId = useId();
  const askQuantity = useAskQuantity();
  const online = useOnline();
  const mounted = useRef(true);
  // Set for a moment after the press on "Increase"; a new question ends it.
  const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stopSettling = () => {
    clearTimeout(settleTimer.current);
    settleTimer.current = undefined;
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stopSettling();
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
      setOffer((current) => (current?.itemId === nextId ? undefined : current));
      setStep((current) =>
        current.kind === "quantity" && current.item.id === nextId
          ? nameStep
          : current,
      );
    },
  );
  // Leaving the quantity ends its step.
  const reportFocus = useUnfoldAfterTap((has) => {
    setFocused(has);
    // Offline the quantity was not saved, so its step stays.
    if (!has && online) setStep(nameStep);
    onFocusChange(has);
  });

  if (step.kind === "quantity") {
    const onList = items?.some((item) => item.id === step.item.id) ?? false;
    if (onList && !step.shown) setStep({ ...step, shown: true });
    if (!onList && step.shown) setStep(nameStep);
  }

  // The question is about an item with the name being added, so it goes when
  // the item goes or is renamed.
  const found = question && items?.find((item) => item.id === question.itemId);
  const duplicate =
    question && found && sameNameKey(found.name) === sameNameKey(question.name)
      ? found
      : undefined;
  if (question && !duplicate) setQuestion(undefined);

  if (offer) {
    const added = items?.find((item) => item.id === offer.itemId);
    if (added && !offer.shown) setOffer({ ...offer, shown: true });
    else if (
      (!added && offer.shown) ||
      (added && added.name !== offer.name) ||
      (catalog && findProduct(catalog, offer.name))
    )
      setOffer(undefined);
  }

  // The question can go, or lose a button, while the focus is on it (another
  // device removed the item): the browser then drops the focus with no blur.
  const focusAbove = useRef(false);
  useLayoutEffect(() => {
    if (!focusAbove.current || document.activeElement !== document.body) return;
    focusAbove.current = false;
    focusField();
  });

  // The best one lowest, nearest the field.
  const products = useMemo(
    // Stryker disable next-line ArrayDeclaration: without a catalog the panel does not look at the products
    () => (catalog ? suggest(catalog, text).toReversed() : []),
    [catalog, text],
  );
  const panel: AddBarPanel = refusal
    ? { kind: "refusal", message: refusal }
    : duplicate
      ? { kind: "question", item: duplicate }
      : catalog && focused && !closed && products.length > 0
        ? { kind: "suggestions", products, catalog }
        : offer
          ? { kind: "offer", offer }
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
    setQuestion(undefined);
    setOffer(undefined);
  };
  const addItem = (
    fields: Omit<CreateItem, "id">,
    next: AddBarStep,
    offered?: Offer,
  ) => {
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
      setOffer(offered);
    });
  };
  // The units of the list's items: its owner's, or mine on my own list.
  // Stryker disable next-line ArrayDeclaration: a unit without an ID is nobody's
  const units = list.catalog?.units ?? catalog?.units ?? [];
  const addProduct = (product: CatalogProduct, own: CatalogResponse) => {
    const { name } = product;
    const { categoryId, unitId, price } = ontoList(product, own, list);
    addItem(
      { name, categoryId, unitId, price },
      askQuantity
        ? { kind: "quantity", item: { id: nextId, name, unitId }, shown: false }
        : nameStep,
    );
  };
  const addNew = (name: string, product: CatalogProduct | undefined) => {
    // A product is one of my catalog's, so the catalog is there with it.
    if (product && catalog) addProduct(product, catalog);
    else
      addItem(
        { name },
        nameStep,
        catalog && { itemId: nextId, name, shown: false },
      );
  };
  const addOrAsk = (name: string, product: CatalogProduct | undefined) => {
    const found = items && findDuplicate(items, name);
    if (!found) {
      addNew(name, product);
      return;
    }
    setRefusal(undefined);
    stopSettling();
    setQuestion({ itemId: found.id, name, product });
  };
  const submit = () => {
    // The question waits for one of its buttons.
    if (panel.kind === "question") return;
    const name = itemNameSchema.safeParse(text);
    if (!name.success) return;
    const product = catalog && findProduct(catalog, name.data);
    addOrAsk(product?.name ?? name.data, product);
  };
  return (
    <div className="flex flex-col gap-2 rounded-t-surface border-t border-border bg-background px-4 py-3 shadow-bar md:px-6">
      {panel.kind === "refusal" && (
        <FormError id={panelId} focus={false}>
          {panel.message}
        </FormError>
      )}
      {(panel.kind === "question" || panel.kind === "offer") && (
        <div
          ref={aboveField}
          onFocus={() => {
            focusAbove.current = true;
            reportFocus(true);
          }}
          onBlur={({ currentTarget, relatedTarget }) => {
            // From button to button, or back to the field, is not leaving.
            if (currentTarget.contains(relatedTarget)) return;
            focusAbove.current = false;
            if (
              relatedTarget !== field.current &&
              relatedTarget !== catalogLink.current &&
              !formOpen.current
            )
              reportFocus(false);
          }}
        >
          {panel.kind === "offer" ? (
            <SaveOffer
              name={panel.offer.name}
              textId={panelId}
              // The form is a window: the focus leaving for it is not leaving.
              onSave={(keyboard) => {
                formOpen.current = true;
                setSaving({
                  itemId: panel.offer.itemId,
                  name: panel.offer.name,
                  field: field.current,
                  keyboard,
                });
              }}
              onClose={() => {
                // On a phone the panel's button keeps the focus under the form's sheet,
                // and its Esc comes here; the form's own Esc closes only the form.
                if (formOpen.current) return;
                focusField();
                setOffer(undefined);
              }}
            />
          ) : (
            <DuplicateQuestion
              key={panel.item.id}
              listId={listId}
              item={panel.item}
              units={units}
              textId={panelId}
              // The focus goes to the field first, within the tap.
              onAddSeparately={() => {
                // The step is taken: a press within the moment is a slip.
                if (settleTimer.current) return;
                focusField();
                // Stryker disable next-line ConditionalExpression: this panel shows only with a question
                if (question) addNew(question.name, question.product);
              }}
              onIncreased={() => {
                focusField();
                flushSync(() => {
                  setText("");
                  setOffer(undefined);
                });
                settleTimer.current = setTimeout(() => {
                  settleTimer.current = undefined;
                  setQuestion(undefined);
                }, SETTLE_MS);
              }}
              onClose={() => {
                focusField();
                setQuestion(undefined);
              }}
            />
          )}
        </div>
      )}
      {saving && (
        <OfferForm
          key={saving.itemId}
          listId={listId}
          list={list}
          itemId={saving.itemId}
          name={saving.name}
          field={saving.field}
          keyboard={saving.keyboard}
          onSaved={() => {
            setOffer((current) =>
              current?.itemId === saving.itemId ? undefined : current,
            );
          }}
          onClose={() => {
            formOpen.current = false;
            setSaving(undefined);
            focusField();
          }}
        />
      )}
      {step.kind === "quantity" ? (
        <QuantityStep
          key={step.item.id}
          listId={listId}
          item={step.item}
          unitName={units.find((unit) => unit.id === step.item.unitId)?.name}
          onFocusChange={reportFocus}
          onDone={() => {
            flushSync(() => {
              setStep(nameStep);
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
            // Stryker disable next-line ArrayDeclaration: for one commit, before the browser draws; other rows drop the highlight too
            items={rows === settledRows ? suggested : []}
            itemToStringValue={(product: CatalogProduct) => product.name}
            // Enter picks only what the arrows chose, never what the mouse is on.
            highlightItemOnHover={false}
            value={text}
            onValueChange={changeText}
          >
            <Autocomplete.Status className="sr-only">
              {suggested.length > 0 &&
                plural(suggested.length, {
                  one: "# suggestion",
                  other: "# suggestions",
                })}
            </Autocomplete.Status>
            {panel.kind === "suggestions" && (
              <Suggestions
                key={settledRows}
                products={panel.products}
                query={text}
                catalog={panel.catalog}
                onPick={(product) => {
                  addOrAsk(product.name, product);
                }}
              />
            )}
            <div className="flex gap-2">
              {/* The catalog browser adds to lists, not to templates. */}
              {!isTemplateOwner(listId) && (
                <Link
                  ref={catalogLink}
                  // The link is part of the bar: passing it is not leaving.
                  onFocus={() => {
                    reportFocus(true);
                  }}
                  onBlur={(event) => {
                    if (
                      event.relatedTarget !== field.current &&
                      !aboveField.current?.contains(event.relatedTarget) &&
                      !formOpen.current
                    )
                      reportFocus(false);
                  }}
                  to={`/lists/${listId}/add`}
                  data-shortcut="browse"
                  state={{ fromList: true }}
                  aria-disabled={busy || undefined}
                  onClick={(event) => {
                    if (busy) event.preventDefault();
                  }}
                  aria-label={t`Add from the catalog`}
                  title={t`Add from the catalog`}
                  className={buttonVariants({
                    variant: "outline",
                    size: "icon",
                  })}
                >
                  <ListTree aria-hidden="true" />
                </Link>
              )}
              <Autocomplete.Input
                ref={field}
                name="item"
                aria-expanded={suggested.length > 0}
                aria-describedby={
                  panel.kind === "refusal" ||
                  panel.kind === "question" ||
                  panel.kind === "offer"
                    ? panelId
                    : undefined
                }
                // Back from the quantity by Enter or Done, not by leaving it.
                autoFocus={focused}
                onFocus={() => {
                  reportFocus(true);
                }}
                onBlur={(event) => {
                  if (
                    !aboveField.current?.contains(event.relatedTarget) &&
                    event.relatedTarget !== catalogLink.current &&
                    !formOpen.current
                  )
                    reportFocus(false);
                }}
                onKeyDown={(event) => {
                  if (endsComposition(event)) {
                    event.preventDefault();
                    event.preventBaseUIHandler();
                  }
                  if (event.key === "Escape") {
                    // On a phone the field keeps the focus under the form's
                    // sheet, and the sheet's own Esc closes only the form.
                    if (formOpen.current) return;
                    // Then the field keeps the focus (KEY-2.5).
                    if (question || panel.kind === "offer")
                      event.preventDefault();
                    if (question) setQuestion(undefined);
                    else if (panel.kind === "offer") setOffer(undefined);
                    else setClosed(true);
                  }
                }}
                maxLength={itemLimits.name}
                data-add-bar
                data-shortcut="add"
                {...noPasswordManager}
                placeholder={t`+ Add item`}
                aria-label={t`Add an item to ${listName}`}
                autoComplete="off"
                // Base UI turns these off; a list's items are plain words.
                autoCapitalize="sentences"
                autoCorrect="on"
                spellCheck
                className="h-12 min-w-0 flex-1 rounded-control border-2 border-input bg-card px-3 outline-none focus:ring-3 focus:ring-ring"
              />
              {/* Pressing Add must not take the focus from the field: on a phone the
          keyboard stays open. On the wrapper, since a disabled button, as after
          an add, gets no press. */}
              <span
                className="flex"
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
              >
                <Button
                  type="submit"
                  className="h-12 px-5"
                  disabled={!online || !itemNameSchema.safeParse(text).success}
                >
                  {t`Add`}
                </Button>
              </span>
            </div>
          </Autocomplete.Root>
        </form>
      )}
    </div>
  );
}
