// Purpose: the page at /lists/:id/add and /templates/:id/add, where a person
// ticks catalog products and adds them to the list or template in one request.
// Logic: shows the catalog as a tree with a tick on each product (ITM-5);
// products whose name is on the list or in the haul, or in the template, are
// marked and cannot be ticked. Ticks live in the page's state, so leaving
// clears them; leaving with 4 or more asks, and so does Deselect all. Add
// waits for the answer, then puts the products into the cached list and goes
// back (in history when the page was opened from the list's screen, else the
// address becomes the screen's). A refusal or a lost answer shows in a box and
// keeps the ticks; the box goes with the next change of a tick or the next
// press. When the answer was lost but the list then holds the batch, the page
// says the products were added, until the next tick. More ticks than a list
// holds are refused on the page, without a request. Offline, Add is disabled.
// On somebody else's list the products go with the owner's categories and
// units, and a price only in the same currency. A shopper is sent to the list,
// and a list I can't open, or a template that is not there, shows what its own
// screen shows.
// Exports: `BrowserPage`, which the routes load as a separate chunk.

import { ArrowLeft } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { plural, t } from "@lingui/core/macro";
import { useIsMutating } from "@tanstack/react-query";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import {
  itemLimits,
  listSchema,
  type CatalogProduct,
  type CatalogResponse,
  type ListWithItems,
} from "@szop/shared";
import logo from "@/brand/logo.svg";
import { ActionRow } from "@/components/ui/action-row.tsx";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import {
  ApiRequestError,
  isTemplateOwner,
  notSaved,
  pagePath,
  refusalText,
  templateOwner,
} from "../../api/client.ts";
import { CatalogSkeleton } from "../../catalog/catalog-skeleton.tsx";
import { CatalogView } from "../../catalog/catalog-view.tsx";
import { Highlighted, indentOf } from "../../catalog/catalog-tree.tsx";
import { priceLabel, type CatalogNode } from "../../catalog/tree.ts";
import { useCatalog } from "../../catalog/use-catalog.ts";
import { holdsScreen } from "../../shell/holds-screen.ts";
import { useLeaveQuestion } from "../../shell/leave-question.tsx";
import { desktopQuery, useMediaQuery } from "../../shell/use-media-query.ts";
import { useOnline } from "../../shell/use-online.ts";
import { BottomBar, ListHeader, useBarOffset } from "../list-screen.tsx";
import { NoAccess } from "../no-access.tsx";
import { useAddItems } from "../use-items.ts";
import { useList } from "../use-lists.ts";
import {
  backToTemplates,
  TemplateMissing,
} from "../../templates/template-missing.tsx";
import { useTicks } from "./use-ticks.ts";

// The question that stops a leave, and the one that stops Deselect all, begin
// at this many ticks (ITM-5.5, ITM-5.6): fewer are easy to tick again.
const askFrom = 4;

const tooMany = (template: boolean) =>
  template
    ? t`A template holds at most ${{ limit: itemLimits.perList }} items. Untick some products here.`
    : t`A list holds at most ${{ limit: itemLimits.perList }} items. Untick some products here.`;

// A product's row; the square is the Checkbox's, at the right as in the
// pictures, and a ticked name is semibold.
function ProductRow({
  product,
  level,
  unit,
  highlight,
  ticked,
  takenBy,
  busy,
  onToggle,
}: {
  product: CatalogProduct;
  level: number;
  unit: string;
  highlight: string | undefined;
  ticked: boolean;
  takenBy: string | undefined;
  busy: boolean;
  onToggle: () => void;
}) {
  const name = <Highlighted text={product.name} query={highlight} />;
  const row = cn("w-full py-2 pr-4 text-base", indentOf(level));
  return (
    <li
      data-product-id={product.id}
      {...(!takenBy && { "data-row": product.id })}
      className={cn("border-t border-border", ticked && "bg-hover")}
    >
      {takenBy ? (
        <div
          className={cn(
            row,
            "flex min-h-12 items-center gap-3 text-muted-foreground",
          )}
        >
          <span className="min-w-0 flex-1 wrap-break-word">{name}</span>
          <span className="shrink-0 text-sm font-semibold">{takenBy}</span>
        </div>
      ) : (
        <Checkbox
          rowMain
          checked={ticked}
          onCheckedChange={onToggle}
          boxLast
          busy={busy}
          label={
            <span
              className={cn(
                "wrap-break-word",
                ticked ? "font-semibold" : "font-normal",
              )}
            >
              {name}
            </span>
          }
          end={
            unit !== "" ? <span className="text-sm">{unit}</span> : undefined
          }
          className={row}
        />
      )}
    </li>
  );
}

function Browser({
  list,
  catalog,
}: {
  list: ListWithItems;
  catalog: CatalogResponse;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const desktop = useMediaQuery(desktopQuery);
  const barRef = useBarOffset();
  const template = isTemplateOwner(list.id);
  const ticks = useTicks(catalog, list, template);
  const online = useOnline();
  const add = useAddItems(list.id);
  const count = ticks.ticked.length;
  const question = useLeaveQuestion(count >= askFrom);
  const [clearing, setClearing] = useState(false);
  // `n` makes the same refusal twice a new announcement; `key` is the ticks
  // it was said for, and it goes when they are not the same any more.
  const [said, setMessage] = useState<{
    text: string;
    n: number;
    key: string;
  }>();
  const message = said?.key === ticks.key ? said : undefined;
  const busy = add.isPending;
  const unitNames = new Map(catalog.units.map((u) => [u.id, u.name]));

  // A layout effect, as in the shell: the title comes with the page.
  useLayoutEffect(() => {
    document.title = `${t`Add to ${{ name: list.name }}`} · Szop`;
  }, [list.name]);

  // Opened from the list's screen: Back goes there. Opened from an address:
  // there is nothing to go back to, so the address becomes the screen's.
  const fromList =
    (location.state as { fromList?: boolean } | null)?.fromList === true;
  const back = () => {
    if (busy) return;
    if (fromList) void navigate(-1);
    else void navigate(pagePath(list.id), { replace: true });
  };

  // Once the save has settled: while it runs, the shell holds every move.
  const gone = useRef(false);
  useEffect(() => {
    if (!add.isSuccess || gone.current) return;
    gone.current = true;
    question.release();
    back();
  });

  // The ticks stay as they are while the save runs: a change then would not
  // be in what is stored, and the page leaves when it is done.
  const change = (action: () => void) => {
    if (!busy) action();
  };

  const say = (text: string) => {
    setMessage((m) => ({ text, n: (m?.n ?? 0) + 1, key: ticks.key }));
  };

  const press = () => {
    if (busy) return;
    if (count > itemLimits.perList) {
      say(tooMany(template));
      return;
    }
    setMessage(undefined);
    add.mutate(
      { items: ticks.items() },
      {
        onError: (error) => {
          say(
            refusalText(error, t`Not saved. Try again in a few minutes.`) ??
              (notSaved(error)
                ? t`Not saved. Check your connection and try again.`
                : t`The products weren't added. Try again.`),
          );
        },
      },
    );
  };

  // The ticks under a category as the tree shows it.
  const selectedIn = (node: CatalogNode): number =>
    node.products.filter((p) => ticks.isTicked(p)).length +
    node.children.reduce((sum, child) => sum + selectedIn(child), 0);

  // A lost answer whose batch was stored: the reload dropped its ticks, so say
  // what happened. The server stores a batch whole or not at all.
  const added =
    add.isError &&
    count === 0 &&
    add.variables.items.every((one) =>
      list.items.some((item) => item.id === one.id),
    );
  const error = added ? (
    <p role="status" className="font-semibold">
      {t`The products were added.`}
    </p>
  ) : (
    message && (
      <FormError key={message.n} focus={false}>
        {message.text}
      </FormError>
    )
  );
  const button = (
    <Button
      busy={busy}
      disabled={!online || count === 0}
      data-shortcut="add"
      onClick={press}
      className={desktop ? undefined : "w-full"}
    >
      {count === 0
        ? t`Add items`
        : t`Add ${plural(count, { one: "# item", other: "# items" })}`}
    </Button>
  );
  // The button stays at the bottom of the column: pinned on a phone, stuck
  // under the tree from lg up (pictures 3.1 and 3.6), the box above it.
  const action: ReactNode = desktop ? (
    <div
      ref={barRef}
      data-pinned-bar
      className="sticky bottom-0 mt-3 flex flex-col items-end gap-2 bg-background py-3"
    >
      {error}
      {button}
    </div>
  ) : (
    <BottomBar tall={added || message !== undefined}>
      <div className="flex w-full flex-col gap-2">
        {error}
        {button}
      </div>
    </BottomBar>
  );

  return (
    <>
      <header className="-ml-2 flex items-center gap-3 pt-2 md:-ml-4 lg:ml-0 lg:pt-0">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t`Back`}
          data-shortcut="back"
          aria-disabled={busy || undefined}
          className="aria-disabled:opacity-50"
          onClick={back}
        >
          <ArrowLeft aria-hidden="true" />
        </Button>
        <h1 className="min-w-0 flex-1 truncate text-xl font-extrabold">
          {t`Add to ${{ name: list.name }}`}
        </h1>
        <img
          src={logo}
          alt=""
          className="size-12 shrink-0 rounded-control lg:hidden"
        />
      </header>
      <div className="mt-4 flex flex-col gap-3">
        <CatalogView
          catalog={catalog}
          selectedIn={selectedIn}
          selectedCount={count}
          aside={
            count > 0 && (
              <TextAction
                aria-disabled={busy || undefined}
                onClick={() => {
                  if (busy) return;
                  if (count >= askFrom) setClearing(true);
                  else change(ticks.clear);
                }}
              >
                {t`Deselect all`}
              </TextAction>
            )
          }
          renderProduct={(product, level, highlight) => (
            <ProductRow
              key={product.id}
              product={product}
              level={level}
              highlight={highlight}
              busy={busy}
              unit={priceLabel(product, unitNames, catalog.currency)}
              ticked={ticks.isTicked(product)}
              takenBy={ticks.takenBy(product)}
              onToggle={() => {
                change(() => {
                  // The next tick ends what was said about the last batch.
                  add.reset();
                  ticks.toggle(product);
                });
              }}
            />
          )}
        />
      </div>
      {action}
      <AlertDialog
        open={question.asking}
        onOpenChange={(next) => {
          if (!next) question.stay();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t`Leave without adding?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {template
                ? plural(count, {
                    one: "# product is selected. They won't be added to the template.",
                    other:
                      "# products are selected. They won't be added to the template.",
                  })
                : plural(count, {
                    one: "# product is selected. They won't be added to the list.",
                    other:
                      "# products are selected. They won't be added to the list.",
                  })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ActionRow
            cancel={<AlertDialogCancel>{t`Cancel`}</AlertDialogCancel>}
            primary={<Button onClick={question.leave}>{t`Leave`}</Button>}
          />
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={clearing} onOpenChange={setClearing}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t`Deselect ${plural(count, { one: "# product", other: "# products" })}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {t`This also clears the ones in closed categories.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ActionRow
            cancel={<AlertDialogCancel>{t`Cancel`}</AlertDialogCancel>}
            primary={
              <Button
                onClick={() => {
                  setClearing(false);
                  change(ticks.clear);
                }}
              >
                {t`Deselect all`}
              </Button>
            }
          />
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// /lists/:id/add and /templates/:id/add. The route has its own header, as a
// list's screen does.
export function BrowserPage() {
  // Stryker disable next-line StringLiteral: the route always supplies :id; the default only satisfies the type
  const { id = "" } = useParams();
  const template = useLocation().pathname.startsWith("/templates/");
  const valid = listSchema.shape.id.safeParse(id).success;
  const query = useList(template ? templateOwner(id) : id, valid);
  const shopper = query.data?.role === "shopper";
  // A shopper adds nothing, so has no use for my catalog.
  const catalog = useCatalog(!shopper);
  // The shell drops a move made while a save holds the screen.
  const saving = useIsMutating({ predicate: holdsScreen }) > 0;

  const missing =
    !valid ||
    (query.error instanceof ApiRequestError && query.error.status === 404);
  if (missing && template) return <TemplateMissing />;
  if (missing) {
    return (
      <>
        <h1 className="sr-only">{t`List`}</h1>
        <ListHeader field={null} />
        <div className="mt-4">
          <NoAccess />
        </div>
      </>
    );
  }
  if (shopper && !saving) return <Navigate replace to={`/lists/${id}`} />;
  const back = template ? backToTemplates() : undefined;
  if (query.isLoadingError || (catalog.isError && !catalog.data)) {
    return (
      <>
        <h1 className="sr-only">{template ? t`Template` : t`Add to list`}</h1>
        <ListHeader field={null} back={back} />
        <div className="mt-4">
          <LoadError
            title={
              template
                ? t`The template could not be loaded.`
                : t`The list could not be loaded.`
            }
            // Stryker disable next-line OptionalChaining: one of the two errors is set whenever this card shows
            // Stryker disable next-line StringLiteral: one of the two errors is set whenever this card shows
            message={(query.error ?? catalog.error)?.message ?? ""}
            onRetry={() => {
              void query.refetch();
              void catalog.refetch();
            }}
          />
        </div>
      </>
    );
  }
  if (!query.data || !catalog.data) {
    return (
      <>
        <h1 className="sr-only">{template ? t`Template` : t`Add to list`}</h1>
        <ListHeader field={null} back={back} />
        <div className="mt-4">
          <Skeleton loading>
            <CatalogSkeleton />
          </Skeleton>
        </div>
      </>
    );
  }
  // Keyed, so ticks never go along from one add page straight to another.
  return (
    <Browser key={query.data.id} list={query.data} catalog={catalog.data} />
  );
}
