CREATE TABLE "category_order_positions" (
	"workspace_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "category_order_positions_pkey" PRIMARY KEY("workspace_id","order_id","category_id"),
	CONSTRAINT "category_order_positions_position_check" CHECK ("category_order_positions"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "category_orders" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "category_orders_pkey" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "category_orders_name_check" CHECK (char_length("category_orders"."name") BETWEEN 1 AND 100)
);
--> statement-breakpoint
CREATE TABLE "template_items" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"template_id" uuid NOT NULL,
	"name" text NOT NULL,
	"quantity" integer,
	"unit_id" uuid,
	"unit_label" text,
	"price" integer,
	"category_id" uuid,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "template_items_pkey" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "template_items_name_check" CHECK (char_length("template_items"."name") BETWEEN 1 AND 100),
	CONSTRAINT "template_items_unit_label_check" CHECK (char_length("template_items"."unit_label") BETWEEN 1 AND 100),
	CONSTRAINT "template_items_note_check" CHECK (char_length("template_items"."note") <= 500),
	CONSTRAINT "template_items_quantity_check" CHECK ("template_items"."quantity" BETWEEN 1 AND 9999000),
	CONSTRAINT "template_items_price_check" CHECK ("template_items"."price" BETWEEN 0 AND 9999999)
);
--> statement-breakpoint
CREATE TABLE "templates" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"name" text NOT NULL,
	"sort_by_category" boolean DEFAULT true NOT NULL,
	"category_order_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "templates_pkey" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "templates_name_check" CHECK (char_length("templates"."name") BETWEEN 1 AND 100)
);
--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN "template_name" text;--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN "category_order_id" uuid;--> statement-breakpoint
ALTER TABLE "category_order_positions" ADD CONSTRAINT "category_order_positions_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category_order_positions" ADD CONSTRAINT "category_order_positions_workspace_id_order_id_fkey" FOREIGN KEY ("workspace_id","order_id") REFERENCES "public"."category_orders"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category_order_positions" ADD CONSTRAINT "category_order_positions_workspace_id_category_id_fkey" FOREIGN KEY ("workspace_id","category_id") REFERENCES "public"."categories"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category_orders" ADD CONSTRAINT "category_orders_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_items" ADD CONSTRAINT "template_items_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_items" ADD CONSTRAINT "template_items_workspace_id_template_id_fkey" FOREIGN KEY ("workspace_id","template_id") REFERENCES "public"."templates"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_items" ADD CONSTRAINT "template_items_workspace_id_unit_id_fkey" FOREIGN KEY ("workspace_id","unit_id") REFERENCES "public"."units"("workspace_id","id") ON DELETE set null ("unit_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_items" ADD CONSTRAINT "template_items_workspace_id_category_id_fkey" FOREIGN KEY ("workspace_id","category_id") REFERENCES "public"."categories"("workspace_id","id") ON DELETE set null ("category_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_workspace_id_category_order_id_fkey" FOREIGN KEY ("workspace_id","category_order_id") REFERENCES "public"."category_orders"("workspace_id","id") ON DELETE set null ("category_order_id") ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "category_orders_workspace_id_name_key" ON "category_orders" USING btree ("workspace_id",lower("name"));--> statement-breakpoint
CREATE INDEX "template_items_workspace_id_template_id_idx" ON "template_items" USING btree ("workspace_id","template_id");--> statement-breakpoint
CREATE UNIQUE INDEX "templates_workspace_id_name_key" ON "templates" USING btree ("workspace_id",lower("name"));--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_workspace_id_category_order_id_fkey" FOREIGN KEY ("workspace_id","category_order_id") REFERENCES "public"."category_orders"("workspace_id","id") ON DELETE set null ("category_order_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_template_name_check" CHECK (char_length("lists"."template_name") BETWEEN 1 AND 100);