ALTER TABLE "list_items" ADD COLUMN "unit_label" text;--> statement-breakpoint
CREATE UNIQUE INDEX "categories_workspace_id_parent_id_name_key" ON "categories" USING btree ("workspace_id",coalesce("parent_id", '00000000-0000-0000-0000-000000000000'::uuid),lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "units_workspace_id_name_key" ON "units" USING btree ("workspace_id",lower("name"));--> statement-breakpoint
ALTER TABLE "list_items" ADD CONSTRAINT "list_items_unit_label_check" CHECK (char_length("list_items"."unit_label") BETWEEN 1 AND 100);