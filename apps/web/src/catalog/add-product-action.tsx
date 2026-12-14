// Purpose: the Add product button in the header of the catalog page on a
// desktop.
// Logic: the header belongs to the route table, the form to the page, so the
// button announces the click on the window and the page listens.
// Exports: `AddProductAction`, for the routes, and `addProductEvent`, the
// event's name, for the page.

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";

export const addProductEvent = "szop:add-product";

export function AddProductAction() {
  return (
    <Button
      onClick={() => {
        window.dispatchEvent(new Event(addProductEvent));
      }}
    >
      <Plus aria-hidden="true" />
      Add product
    </Button>
  );
}
