CREATE TABLE `inbound_admission` (
	`reservation_id` text PRIMARY KEY NOT NULL,
	`raw_r2_key` text NOT NULL,
	`day_key` text NOT NULL,
	`raw_bytes` integer NOT NULL,
	`reserved_bytes` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `inbound_admission_day_idx` ON `inbound_admission` (`day_key`);--> statement-breakpoint
CREATE INDEX `inbound_admission_raw_idx` ON `inbound_admission` (`raw_r2_key`);