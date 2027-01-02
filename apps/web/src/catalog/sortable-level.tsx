// Purpose: dragging the categories of one level of the category mode into a
// new order, by mouse, touch (a long press) or keyboard.
// Logic: one dnd-kit context per level, so a row never leaves its level. A
// drop sends the level's whole order through the order hook and draws it at
// once; Esc or a drop outside sends nothing. The screen reader hears where
// the row is picked up, moved, dropped or put back. The handles are off
// offline and while an order of their level is saving. While dragged, the row
// floats under the pointer, drawn as its row (chevron, icon, ⋮ and height), and
// its place shows as a dashed slot. The handle's description asks a screen
// reader user to leave scan mode, which takes Space and the arrows.
// Exports: `SortableLevel`, around a level's list, which hands it the level's
// rows in the order to draw; `SortableItem`, a row's <li>, which hands the row
// its handle.

import { i18n } from "@lingui/core";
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
import { msg, t } from "@lingui/core/macro";
import { useIsMutating } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, MoreVertical } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import type { CategoryIcon as IconName } from "@szop/shared";
import { CategoryIcon } from "@/components/ui/category-icon.tsx";
import {
  CountPill,
  DragGrip,
  DragHandle,
  dragSlot,
  LiftedRow,
} from "@/components/ui/drag.tsx";
import { cn } from "@/lib/utils.ts";
import { useOnline } from "../shell/use-online.ts";
import type { CatalogNode } from "./tree.ts";
import { iconAt } from "./category-icon.ts";
import { orderKey, useReorderCategories } from "./use-categories.ts";

const instructions = msg`Press Space to pick up the category, then use the arrow keys to move it, Space to drop, Escape to cancel. With a screen reader, turn off scan or browse mode first.`;

export function SortableLevel({
  parentId,
  parentName,
  nodes,
  indent,
  open,
  icons,
  children,
}: {
  parentId: string | null;
  // The parent's name for the screen reader; null at the top level.
  parentName: string | null;
  nodes: readonly CatalogNode[];
  // The level's indent class, for the floating row.
  indent: string | undefined;
  // The open categories, so the floating row's chevron matches its row's.
  open: ReadonlySet<string>;
  // The whole tree's icons: a level's own rows would miss an inherited one.
  icons: ReadonlyMap<string, IconName>;
  // The level's list, given its rows in the order to draw.
  children: (nodes: readonly CatalogNode[]) => ReactNode;
}) {
  const online = useOnline();
  const reorder = useReorderCategories(parentId);
  // A drop's order, drawn until the cache's order changes: the cache tells
  // React a moment later, and for that moment dnd-kit would draw the rows
  // back in their old places, then swap them (dnd-kit's advice: reorder in
  // onDragEnd itself).
  const [drop, setDrop] = useState<{
    from: string;
    ids: string[];
  } | null>(null);
  const from = nodes.map((node) => node.category.id).join();
  if (drop && drop.from !== from) setDrop(null);
  const shown =
    drop?.from === from
      ? drop.ids.flatMap(
          (id) => nodes.find((node) => node.category.id === id) ?? [],
        )
      : nodes;
  const ids = shown.map((node) => node.category.id);
  // A drop and Move up or down of this level share its order key.
  const saving =
    // Stryker disable next-line BooleanLiteral: no level's order key starts another's, since the parent's ID ends it
    useIsMutating({ mutationKey: orderKey(parentId), exact: true }) > 0;
  // The row last picked up; DragOverlay draws it only while a drag lasts.
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null);
  // Picking up is "over" the row itself: that is not a move to announce.
  // Stryker disable next-line BooleanLiteral: onDragStart sets it before any over is announced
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

  // dnd-kit hands only the IDs of this level's rows.
  const nameOf = (id: UniqueIdentifier) =>
    // Stryker disable next-line OptionalChaining: the ID is always one of the level's
    // Stryker disable next-line StringLiteral: the ID is always one of the level's
    nodes.find((node) => node.category.id === id)?.category.name ?? "";
  const placeOf = (id: UniqueIdentifier) => ids.indexOf(String(id)) + 1;
  const count = ids.length;
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      justPicked.current = true;
      const name = nameOf(active.id);
      const place = placeOf(active.id);
      return parentName === null
        ? t`Picked up ${name}, position ${place} of ${count} in the top level. Use the arrow keys to move, Space to drop, Escape to cancel.`
        : t`Picked up ${name}, position ${place} of ${count} in ${{ parent: parentName }}. Use the arrow keys to move, Space to drop, Escape to cancel.`;
    },
    onDragOver: ({ active, over }) => {
      const first = justPicked.current;
      justPicked.current = false;
      if (!over || first) return undefined;
      return t`${{ name: nameOf(active.id) }} moved to position ${{ place: placeOf(over.id) }} of ${count}`;
    },
    onDragEnd: ({ active, over }) =>
      over
        ? t`${{ name: nameOf(active.id) }} dropped at position ${{ place: placeOf(over.id) }} of ${count}`
        : cancelled(active.id),
    onDragCancel: ({ active }) => cancelled(active.id),
  };
  function cancelled(id: UniqueIdentifier) {
    return t`Moving cancelled, ${{ name: nameOf(id) }} is back at position ${{ place: placeOf(id) }}`;
  }

  const active = nodes.find((node) => node.category.id === activeId);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: i18n._(instructions) },
      }}
      onDragStart={({ active: picked }) => {
        setActiveId(picked.id);
      }}
      onDragEnd={({ active: dropped, over }) => {
        if (!over || over.id === dropped.id) return;
        const order = arrayMove(
          ids,
          ids.indexOf(String(dropped.id)),
          ids.indexOf(String(over.id)),
        );
        setDrop({ from, ids: order });
        // A quick refusal can put the cache back before React sees it change.
        reorder.mutate(order, {
          onSettled: () => {
            setDrop(null);
          },
        });
      }}
    >
      <SortableContext
        items={ids}
        strategy={verticalListSortingStrategy}
        disabled={!online || saving}
      >
        {children(shown)}
      </SortableContext>
      <DragOverlay>
        {active && (
          // Drawn as its row is, chevron and ⋮ included, so nothing in it
          // moves when it is picked up or dropped.
          <LiftedRow
            className={cn(
              indent,
              "pr-1",
              // A top-level row is taller and rounder than a subcategory's.
              parentId === null && "min-h-14 rounded-surface",
            )}
          >
            <DragGrip />
            {active.children.length === 0 ? (
              <span aria-hidden="true" className="size-5 shrink-0" />
            ) : open.has(active.category.id) ? (
              <ChevronDown
                aria-hidden="true"
                className="size-5 shrink-0 text-link"
              />
            ) : (
              <ChevronRight
                aria-hidden="true"
                className="size-5 shrink-0 text-link"
              />
            )}
            <CategoryIcon {...iconAt(icons, active.category.id)} />
            <span className="min-w-0 flex-1 py-2 font-semibold wrap-break-word">
              {active.category.name}
            </span>
            <CountPill>{active.productCount}</CountPill>
            <span
              aria-hidden="true"
              className="grid size-12 shrink-0 place-items-center"
            >
              <MoreVertical className="size-5" />
            </span>
          </LiftedRow>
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
      data-rows={node.depth === 0 || undefined}
      // dnd-kit moves the rows by a computed transform.
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(className, isDragging && dragSlot)}
    >
      {children(
        <DragHandle
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={t`Move ${{ name: node.category.name }}`}
        />,
      )}
    </li>
  );
}
