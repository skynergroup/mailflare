CREATE TABLE `outbound_job_admissions` (
	`job_id` text PRIMARY KEY NOT NULL,
	`cycle_key` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `outbound_admissions_cycle_idx` ON `outbound_job_admissions` (`cycle_key`);
--> statement-breakpoint
CREATE TABLE `send_quota_ledger` (
	`reservation_id` text PRIMARY KEY NOT NULL,
	`recipients` integer NOT NULL,
	`cycle_key` text NOT NULL,
	`hour_key` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `send_quota_cycle_idx` ON `send_quota_ledger` (`cycle_key`);
--> statement-breakpoint
CREATE INDEX `send_quota_hour_idx` ON `send_quota_ledger` (`hour_key`);
