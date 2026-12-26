// Purpose: the one menu, shown in the phone's drawer and in the desktop's
// sidebar.
// Logic: marks the current page, and the one that is being loaded.
// Exports: `Menu`, for app-shell.tsx.

import { t } from "@lingui/core/macro";
import {
  Archive,
  FileText,
  List,
  ListTree,
  LoaderCircle,
  Palette,
  Ruler,
  Settings,
  type LucideIcon,
} from "lucide-react";
import { Link, NavLink } from "react-router";
import logo from "@/brand/logo.svg";
import { cn } from "@/lib/utils.ts";
import type { ShortcutId } from "../keyboard/shortcuts.ts";
import { usePendingTo } from "./use-pending-to.ts";
import { AccountBox } from "./account-box.tsx";
import { ApiStatus } from "./api-status.tsx";

function MenuLink({
  to,
  icon: Icon,
  label,
  shortcut,
  onNavigate,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  shortcut?: ShortcutId;
  onNavigate?: (() => void) | undefined;
}) {
  const busy = usePendingTo(to);
  return (
    <NavLink
      to={to}
      end
      aria-busy={busy || undefined}
      data-shortcut={shortcut}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
          "flex min-h-12 items-center gap-3 rounded-control px-3 font-semibold outline-none hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          (isActive || busy) && "bg-accent text-accent-foreground",
        )
      }
    >
      <Icon aria-hidden="true" className="size-5" />
      {label}
      {busy && (
        <LoaderCircle
          aria-hidden="true"
          className="ml-auto size-5 motion-safe:animate-spin"
        />
      )}
    </NavLink>
  );
}

// The one menu, in the phone's drawer and in the desktop's sidebar, so the
// two cannot drift (visual-design.md, section 5). It lists only the pages
// that exist (ADR 0049); each phase adds its own entry.
export function Menu({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex min-h-full flex-col gap-4 p-3">
      <Link
        to="/"
        onClick={onNavigate}
        aria-label={t`Szop, Lists`}
        className="flex min-h-12 items-center gap-2 self-start rounded-control px-3 outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <img src={logo} alt="" width={48} height={48} />
        <span className="text-2xl font-bold text-link">szop</span>
      </Link>
      <ul className="flex flex-col gap-1">
        <li>
          <MenuLink
            to="/"
            icon={List}
            label={t`Lists`}
            shortcut="go-lists"
            onNavigate={onNavigate}
          />
        </li>
        <li>
          <MenuLink
            to="/archive"
            icon={Archive}
            label={t`Archive`}
            shortcut="go-archive"
            onNavigate={onNavigate}
          />
        </li>
      </ul>
      <div>
        <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t`Setup`}
        </p>
        <ul className="flex flex-col gap-1">
          <li>
            <MenuLink
              to="/catalog"
              icon={ListTree}
              label={t`Catalog`}
              shortcut="go-catalog"
              onNavigate={onNavigate}
            />
          </li>
          <li>
            <MenuLink
              to="/units"
              icon={Ruler}
              label={t`Units`}
              shortcut="go-units"
              onNavigate={onNavigate}
            />
          </li>
          <li>
            <MenuLink
              to="/templates"
              icon={FileText}
              label={t`Templates`}
              shortcut="go-templates"
              onNavigate={onNavigate}
            />
          </li>
        </ul>
      </div>
      <div>
        <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t`Developer`}
        </p>
        <ul className="flex flex-col gap-1">
          <li>
            <MenuLink
              to="/design"
              icon={Palette}
              label={t`Design system`}
              onNavigate={onNavigate}
            />
          </li>
        </ul>
      </div>
      <div className="mt-auto flex flex-col gap-3 border-t border-border pt-3">
        <MenuLink
          to="/settings"
          icon={Settings}
          label={t`Settings`}
          shortcut="go-settings"
          onNavigate={onNavigate}
        />
        <AccountBox onNavigate={onNavigate} />
        <ApiStatus />
      </div>
    </div>
  );
}
