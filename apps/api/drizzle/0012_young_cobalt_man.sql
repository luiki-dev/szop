CREATE TABLE "contacts" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"email" text NOT NULL,
	"name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contacts_pkey" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "contacts_workspace_id_email_key" UNIQUE("workspace_id","email"),
	CONSTRAINT "contacts_email_check" CHECK ("contacts"."email" = lower("contacts"."email")),
	CONSTRAINT "contacts_name_check" CHECK (char_length("contacts"."name") BETWEEN 1 AND 50)
);
--> statement-breakpoint
CREATE TABLE "list_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"list_id" uuid NOT NULL,
	"role" text NOT NULL,
	"email" text,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "list_links_role_check" CHECK ("list_links"."role" IN ('shopper', 'editor')),
	CONSTRAINT "list_links_email_check" CHECK ("list_links"."email" = lower("list_links"."email"))
);
--> statement-breakpoint
CREATE TABLE "list_members" (
	"user_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"list_id" uuid NOT NULL,
	"role" text NOT NULL,
	"guest_name" text,
	"invited_email" text,
	"link_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "list_members_pkey" PRIMARY KEY("user_id","list_id"),
	CONSTRAINT "list_members_role_check" CHECK ("list_members"."role" IN ('shopper', 'editor')),
	CONSTRAINT "list_members_guest_name_check" CHECK (char_length("list_members"."guest_name") BETWEEN 1 AND 50)
);
--> statement-breakpoint
ALTER TABLE "list_items" ADD COLUMN "checked_by" uuid;--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN "currency" text DEFAULT 'EUR' NOT NULL;--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "templates" ADD COLUMN "currency" text DEFAULT 'EUR' NOT NULL;--> statement-breakpoint
UPDATE "lists" SET "currency" = "workspaces"."currency" FROM "workspaces" WHERE "workspaces"."id" = "lists"."workspace_id" AND "lists"."currency" <> "workspaces"."currency";--> statement-breakpoint
UPDATE "templates" SET "currency" = "workspaces"."currency" FROM "workspaces" WHERE "workspaces"."id" = "templates"."workspace_id" AND "templates"."currency" <> "workspaces"."currency";--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_links" ADD CONSTRAINT "list_links_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_links" ADD CONSTRAINT "list_links_workspace_id_list_id_fkey" FOREIGN KEY ("workspace_id","list_id") REFERENCES "public"."lists"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_members" ADD CONSTRAINT "list_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_members" ADD CONSTRAINT "list_members_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_members" ADD CONSTRAINT "list_members_workspace_id_list_id_fkey" FOREIGN KEY ("workspace_id","list_id") REFERENCES "public"."lists"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "list_links_workspace_id_list_id_idx" ON "list_links" USING btree ("workspace_id","list_id");--> statement-breakpoint
CREATE UNIQUE INDEX "list_links_workspace_id_list_id_role_key" ON "list_links" USING btree ("workspace_id","list_id","role") WHERE "list_links"."email" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "list_links_workspace_id_list_id_email_key" ON "list_links" USING btree ("workspace_id","list_id","email") WHERE "list_links"."email" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "list_members_workspace_id_list_id_idx" ON "list_members" USING btree ("workspace_id","list_id");--> statement-breakpoint
ALTER TABLE "list_items" ADD CONSTRAINT "list_items_checked_by_fkey" FOREIGN KEY ("checked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "list_items_checked_by_idx" ON "list_items" USING btree ("checked_by");--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_currency_check" CHECK ("lists"."currency" ~ '^[A-Z]{3}$');--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_note_check" CHECK (char_length("lists"."note") <= 2000);--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_currency_check" CHECK ("templates"."currency" ~ '^[A-Z]{3}$');