// Purpose: dragging the categories of one level of the category mode into a
// new order, by mouse, touch (a long press) or keyboard.
// Logic: one dnd-kit context per level, so a row never leaves its level. A
// drop sends the level's whole order through the order hook; Esc or a drop
// outside sends nothing. The screen reader hears where the row is picked up,
// moved, dropped or put back. The handles are off offline and while an order
// of their level is saving. While dragged, the row floats under the pointer
// and its place shows as a dashed slot.
// Exports: `SortableLevel`, around a level's list; `SortableItem`, a row's
// <li>, which hands the row its handle.

import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useIsMutating } from "@tanstack/react-query";
import { GripVertical } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils.ts";
import { useOnline } from "../shell/use-online.ts";
import type { CatalogNode } from "./tree.ts";
import { useReorderCategories } from "./use-categories.ts";

const instructions = {
  draggable:
    "Press Space to pick up the category, then use the arrow keys to move it, Space to drop, Escape to cancel.",
};

export function SortableLevel({
  parentId,
  parentName,
  nodes,
  indent,
  children,
}: {
  parentId: string | null;
  // The parent's name for the screen reader; null at the top level.
  parentName: string | null;
  nodes: readonly CatalogNode[];
  // The level's indent class, for the floating row.
  indent: string | undefined;
  children: ReactNode;
}) {
  const online = useOnline();
  const reorder = useReorderCategories(parentId);
  const ids = nodes.map((node) => node.category.id);
  // An order's variables are its level's IDs (Move up and down send them
  // too), so a level is saving when an order holds one of its IDs.
  const saving =
    useIsMutating({
      mutationKey: ["catalog"],
      predicate: (mutation) => {
        const sent: unknown = mutation.state.variables;
        return Array.isArray(sent) && sent.includes(ids[0]);
      },
    }) > 0;
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null);
  // Picking up is "over" the row itself: that is not a move to announce.
  const justPicked = useRef(false);
  const sensors = useSensors(
    useSensor(MouseSensor),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const nameOf = (id: UniqueIdentifier) =>
    nodes.find((node) => node.category.id === id)?.category.name ?? "";
  const placeOf = (id: UniqueIdentifier) => ids.indexOf(String(id)) + 1;
  const of = String(ids.length);
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      justPicked.current = true;
      return `Picked up ${nameOf(active.id)}, position ${String(placeOf(active.id))} of ${of} in ${parentName ?? "the top level"}. Use the arrow keys to move, Space to drop, Escape to cancel.`;
    },
    onDragOver: ({ active, over }) => {
      const first = justPicked.current;
      justPicked.current = false;
      if (!over || (first && over.id === active.id)) return undefined;
      return `${nameOf(active.id)} moved to position ${String(placeOf(over.id))} of ${of}`;
    },
    onDragEnd: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} dropped at position ${String(placeOf(over.id))} of ${of}`
        : cancelled(active.id),
    onDragCancel: ({ active }) => cancelled(active.id),
  };
  function cancelled(id: UniqueIdentifier) {
    return `Moving cancelled, ${nameOf(id)} is back at position ${String(placeOf(id))}`;
  }

  const active = nodes.find((node) => node.category.id === activeId);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{ announcements, screenReaderInstructions: instructions }}
      onDragStart={({ active: picked }) => {
        setActiveId(picked.id);
      }}
      onDragCancel={() => {
        setActiveId(null);
      }}
      onDragEnd={({ active: dropped, over }) => {
        setActiveId(null);
        if (!over || over.id === dropped.id) return;
        reorder.mutate(
          arrayMove(
            ids,
            ids.indexOf(String(dropped.id)),
            ids.indexOf(String(over.id)),
          ),
        );
      }}
    >
      <SortableContext
        items={ids}
        strategy={verticalListSortingStrategy}
        disabled={!online || saving}
      >
        {children}
      </SortableContext>
      <DragOverlay>
        {active && (
          <div
            className={cn(
              "flex min-h-13 items-center gap-2 rounded-control bg-card pr-4 text-card-foreground shadow-lg",
              indent,
            )}
          >
            <span className="grid h-12 w-8 shrink-0 place-items-center text-muted-foreground">
              <GripVertical aria-hidden="true" className="size-5" />
            </span>
            <span className="min-w-0 flex-1 py-2 font-semibold wrap-break-word">
              {active.category.name}
            </span>
            <span className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-sm font-semibold text-accent-foreground tabular-nums">
              {active.productCount}
            </span>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

export function SortableItem({
  node,
  className,
  children,
}: {
  node: CatalogNode;
  className?: string | undefined;
  // The row and what is under it, given the handle to draw at its left.
  children: (handle: ReactNode) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: node.category.id });
  return (
    <li
      ref={setNodeRef}
      // dnd-kit moves the rows by a computed transform.
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        className,
        isDragging &&
          "rounded-control bg-transparent outline-2 -outline-offset-2 outline-input outline-dashed *:invisible",
      )}
    >
      {children(
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Move ${node.category.name}`}
          className="-ml-2 grid h-12 w-8 shrink-0 touch-manipulation place-items-center rounded-control text-muted-foreground outline-none focus-visible:text-foreground focus-visible:ring-3 focus-visible:ring-ring aria-disabled:opacity-50"
        >
          <GripVertical aria-hidden="true" className="size-5" />
        </button>,
      )}
    </li>
  );
}
