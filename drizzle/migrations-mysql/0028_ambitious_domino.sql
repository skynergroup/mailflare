CREATE TABLE `outbound_job_admissions` (
	`job_id` varchar(191) NOT NULL,
	`cycle_key` varchar(191) NOT NULL,
	`created_at` bigint NOT NULL,
	CONSTRAINT `outbound_job_admissions_job_id` PRIMARY KEY(`job_id`)
);
--> statement-breakpoint
CREATE TABLE `send_quota_ledger` (
	`reservation_id` varchar(191) NOT NULL,
	`recipients` bigint NOT NULL,
	`cycle_key` varchar(191) NOT NULL,
	`hour_key` varchar(191) NOT NULL,
	`created_at` bigint NOT NULL,
	CONSTRAINT `send_quota_ledger_reservation_id` PRIMARY KEY(`reservation_id`)
);
--> statement-breakpoint
CREATE INDEX `outbound_admissions_cycle_idx` ON `outbound_job_admissions` (`cycle_key`);
--> statement-breakpoint
CREATE INDEX `send_quota_cycle_idx` ON `send_quota_ledger` (`cycle_key`);
--> statement-breakpoint
CREATE INDEX `send_quota_hour_idx` ON `send_quota_ledger` (`hour_key`);
