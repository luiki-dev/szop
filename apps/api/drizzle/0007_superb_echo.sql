ALTER TABLE "products" ADD COLUMN "price" integer;--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "step" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "products_workspace_id_name_key" ON "products" USING btree ("workspace_id",lower("name"));--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_price_check" CHECK ("products"."price" BETWEEN 0 AND 9999999);--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "units_step_check" CHECK ("units"."step" BETWEEN 1 AND 9999000);--> statement-breakpoint
-- Added by hand: the units the seed gave existing workspaces get their steps,
-- every other unit keeps the default (PH-26 spec, 2.1).
UPDATE "units" SET "step" = CASE "name" WHEN 'kg' THEN 500 ELSE 100000 END WHERE "name" IN ('kg', 'g', 'ml');
