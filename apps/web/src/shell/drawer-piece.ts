// Purpose: the loading of the phone's menu drawer, which stays out of the first
// screen's chunks (NFR-3.1).
// Logic: keeps the piece once it has come, so a new frame draws an open drawer
// at once. A failed load is not kept, so the next try loads it anew.
// Exports: `drawerPiece`, for the app's frame.

export const drawerPiece: {
  loaded: typeof import("./menu-drawer.tsx") | undefined;
  load: () => Promise<typeof import("./menu-drawer.tsx")>;
} = {
  loaded: undefined,
  load: () => import("./menu-drawer.tsx"),
};
