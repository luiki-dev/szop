// Purpose: test helper: reads a color from the screen as the user sees it.
// Logic: takes a screenshot of one spot and reads its pixel.
// Exports: `redLevel`.

import type { Page } from "@playwright/test";

// The red level of one pixel of the window, as painted: a backdrop's tint
// shows only on a screenshot, not in any computed style.
export async function redLevel(page: Page, x: number, y: number) {
  const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes]));
    const context = new OffscreenCanvas(1, 1).getContext("2d");
    context?.drawImage(bitmap, 0, 0);
    return context?.getImageData(0, 0, 1, 1).data[0] ?? 0;
  }, png.toString("base64"));
}
