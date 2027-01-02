// Purpose: the page at /design, which shows the design tokens and the house
// elements, so that the styles can be checked by eye.
// Logic: none but the ticks of its checkboxes and its open window; it lists the
// colors, the type sizes, the buttons, the form elements, the icons, the
// shapes, the section card, the rows that can be clicked and the elements of
// dragging a row.
// Exports: `DesignPage`, for the routes.

// Stryker disable all: the colour-role page: class names and labels; design-page.test.tsx checks every entry shows
import {
  Check,
  Menu,
  Plus,
  ShoppingBag,
  Trash2,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button.tsx";
import { CategoryIcon } from "@/components/ui/category-icon.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  CountPill,
  DragGrip,
  DragHandle,
  dragSlot,
  LiftedRow,
} from "@/components/ui/drag.tsx";
import {
  FieldRow,
  FormField,
  fieldControl,
} from "@/components/ui/form-field.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { OrDivider } from "@/components/ui/or-divider.tsx";
import { Section as CardSection } from "@/components/ui/section.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import { colorRoles } from "./roles.ts";

// The palette itself, the one place a component shows raw palette colors
// (visual-design.md, section 3).
const palette = [
  { name: "fur", className: "bg-fur" },
  { name: "sage-100", className: "bg-sage-100" },
  { name: "sage-300", className: "bg-sage-300" },
  { name: "sage-500", className: "bg-sage-500" },
  { name: "sage-700", className: "bg-sage-700" },
  { name: "sage-800", className: "bg-sage-800" },
  { name: "sage-950", className: "bg-sage-950" },
];

const icons: { name: string; Icon: LucideIcon }[] = [
  { name: "Menu", Icon: Menu },
  { name: "Plus", Icon: Plus },
  { name: "Check", Icon: Check },
  { name: "Trash", Icon: Trash2 },
  { name: "Undo", Icon: Undo2 },
  { name: "Shopping bag", Icon: ShoppingBag },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Forms() {
  const [ticked, setTicked] = useState(true);
  const [open, setOpen] = useState(false);
  const row = { checked: ticked, onCheckedChange: setTicked };
  return (
    <div className="rounded-surface bg-card p-4 text-card-foreground">
      <div className="flex flex-col gap-3">
        <FormField label="A field" htmlFor="design-field">
          <input id="design-field" className={fieldControl} />
        </FormField>
        <FormField label="An optional field" htmlFor="design-optional" optional>
          <input id="design-optional" className={fieldControl} />
        </FormField>
        <FieldRow>
          <FormField label="A field in a row" htmlFor="design-row-a">
            <input id="design-row-a" className={fieldControl} />
          </FormField>
          <FormField
            label="A long label that wraps"
            htmlFor="design-row-b"
            optional
          >
            <input id="design-row-b" className={fieldControl} />
          </FormField>
        </FieldRow>
        <FormField
          label="A field with an error"
          htmlFor="design-error"
          error="Enter a name."
        >
          <input
            id="design-error"
            className={fieldControl}
            aria-invalid
            aria-describedby="design-error-error"
          />
        </FormField>
      </div>
      <Checkbox {...row} label="Checkbox" hint="With a hint" />
      <Checkbox {...row} label="Box last" end="€1.29 / l" boxLast />
      <Checkbox {...row} label="Busy" busy />
      <Checkbox {...row} label="Disabled" disabled />
      <OrDivider>or another way</OrDivider>
      <Button
        variant="outline"
        className="mt-3"
        onClick={() => {
          setOpen(true);
        }}
      >
        Open a form window
      </Button>
      <FormWindow
        open={open}
        onOpenChange={setOpen}
        title="Form window"
        finalFocus={() => true}
        picking={false}
      >
        <p className="mt-3">A sheet on a phone, a dialog on a desktop.</p>
      </FormWindow>
    </div>
  );
}

// Szop's tokens and first components, in the current color scheme, for
// checking the styles in the browser (ADR 0048). The shell gives it its
// title.
export function DesignPage() {
  return (
    <>
      <p className="mt-1 text-sm text-muted-foreground">
        Szop's tokens and components, in the current color scheme.
      </p>

      <Section title="Colors">
        <ul className="grid grid-cols-3 gap-2">
          {colorRoles.map((role) => (
            <li key={role.name} data-role={role.name} className="text-xs">
              <div
                className={cn(
                  "flex h-12 items-center justify-center rounded-control border border-border text-base font-semibold",
                  role.className,
                  role.foreground?.className,
                )}
              >
                {role.foreground ? "Aa" : null}
              </div>
              <p className="mt-1 break-words">
                {role.name}
                {role.foreground ? ` / ${role.foreground.name}` : null}
              </p>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
          <TextAction to="/design">A link on the page</TextAction>
          <span className="rounded-control bg-card px-2">
            <TextAction to="/design">A link on a card</TextAction>
          </span>
        </div>
        <ul className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
          {palette.map((color) => (
            <li key={color.name} className="flex items-center gap-1">
              <span
                aria-hidden="true"
                className={cn(
                  "size-4 rounded-full border border-border",
                  color.className,
                )}
              />
              {color.name}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Type">
        <div className="rounded-surface bg-card p-4 text-card-foreground">
          <p className="text-2xl font-extrabold">Screen title 800</p>
          <p className="mt-1 text-lg font-bold">Heading 700</p>
          <p className="mt-1 font-semibold">Label 600</p>
          <p className="mt-1">Body 400 · Żółć ąę</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Smallest text, 12 px
          </p>
          <p className="mt-2 tabular-nums">€28.47 · 1,111.00 · 3 × 0.5 kg</p>
        </div>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap gap-2">
          <Button>Primary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Delete</Button>
          <Button data-focused="">Focused</Button>
          <Button blocked>Blocked</Button>
        </div>
      </Section>

      <Section title="Forms">
        <Forms />
      </Section>

      <Section title="Icons">
        <ul className="flex flex-wrap gap-4">
          {icons.map(({ name, Icon }) => (
            <li key={name} className="flex flex-col items-center gap-1 text-xs">
              <Icon aria-hidden="true" className="size-6" />
              {name}
            </li>
          ))}
        </ul>
        <ul className="mt-4 flex flex-wrap items-end gap-4">
          {([20, 24, 32] as const).map((size) => (
            <li key={size} className="flex flex-col items-center gap-1 text-xs">
              <CategoryIcon icon="red-apple" size={size} />
              Category {size}
            </li>
          ))}
          <li className="flex flex-col items-center gap-1 text-xs">
            <CategoryIcon icon="red-apple" muted />
            Muted
          </li>
        </ul>
      </Section>

      <Section title="Shape">
        <div className="rounded-surface bg-card p-4 text-sm text-card-foreground">
          Card · 18 px radius
          <p className="text-muted-foreground">Buttons and inputs 12 px</p>
        </div>
        <div className="mt-2 rounded-t-sheet bg-haul px-4 py-3 text-sm text-haul-foreground">
          Haul · 24 px top corners
        </div>
      </Section>

      <div className="mt-6">
        <CardSection title="Section">
          <p className="text-sm">
            One of several cards on a page, as on Settings. A page's one
            centered box is a Card.
          </p>
        </CardSection>
      </div>

      <Section title="Rows">
        <button
          type="button"
          className="flex min-h-14 w-full items-center rounded-surface pressable bg-card px-4 text-left font-semibold text-card-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          A row that does something
        </button>
        <div className="mt-2 rounded-surface bg-haul p-3 text-haul-foreground">
          <button
            type="button"
            className="flex min-h-12 items-center gap-2 rounded-full pressable-dark bg-haul-chip px-3 text-sm font-bold outline-none focus-visible:ring-3 focus-visible:ring-haul-accent"
          >
            A chip in the cart
            <span className="text-xs text-haul-muted">€1.20</span>
          </button>
        </div>
      </Section>

      <Section title="Dragging">
        <div className="flex flex-col gap-2">
          <div className="flex min-h-13 items-center gap-2 rounded-control bg-card pr-4 pl-4 text-card-foreground">
            <DragHandle aria-label="Move Bakery" />
            <span className="flex-1 font-semibold">Bakery</span>
            <CountPill>12</CountPill>
          </div>
          <LiftedRow className="pl-4">
            <DragGrip />
            <span className="flex-1 font-semibold">Dairy & eggs · lifted</span>
            <CountPill>24</CountPill>
          </LiftedRow>
          <div aria-hidden="true" className={cn("min-h-13", dragSlot)} />
        </div>
      </Section>
    </>
  );
}
