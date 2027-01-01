// What is tested: the set of category icons (category-icons.ts).
//
// Cases:
// - the category icons:
//   - CAT-5.2: no name is in the groups twice
//   - CAT-5.2: the schema takes a name of the set and refuses any other

import { describe, expect, it } from "vitest";
import {
  categoryIconGroups,
  categoryIconSchema,
  neutralIcon,
} from "./category-icons.ts";

describe("the category icons", () => {
  it("CAT-5.2: no name is in the groups twice", () => {
    const all = categoryIconGroups.flatMap((group) => [...group.icons]);

    expect(all).toHaveLength(new Set(all).size);
    expect(all).toContain(neutralIcon);
  });

  it("CAT-5.2: the schema takes a name of the set and refuses any other", () => {
    expect(categoryIconSchema.parse("cheese-wedge")).toBe("cheese-wedge");
    expect(categoryIconSchema.safeParse("Bad Icon").success).toBe(false);
    expect(categoryIconSchema.safeParse("unicorn").success).toBe(false);
  });
});
