ALTER TABLE "sessions" ADD COLUMN "guest_user_id" uuid;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_guest_user_id_fkey" FOREIGN KEY ("guest_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sessions_guest_user_id_idx" ON "sessions" USING btree ("guest_user_id");