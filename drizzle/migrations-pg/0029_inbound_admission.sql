CREATE TABLE "inbound_admission" (
	"reservation_id" text PRIMARY KEY NOT NULL,
	"raw_r2_key" text NOT NULL,
	"day_key" text NOT NULL,
	"raw_bytes" bigint NOT NULL,
	"reserved_bytes" bigint NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE INDEX "inbound_admission_day_idx" ON "inbound_admission" USING btree ("day_key");--> statement-breakpoint
CREATE INDEX "inbound_admission_raw_idx" ON "inbound_admission" USING btree ("raw_r2_key");