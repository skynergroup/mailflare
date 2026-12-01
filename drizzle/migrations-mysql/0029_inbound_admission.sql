CREATE TABLE `inbound_admission` (
	`reservation_id` varchar(191) NOT NULL,
	`raw_r2_key` varchar(512) NOT NULL,
	`day_key` varchar(191) NOT NULL,
	`raw_bytes` bigint NOT NULL,
	`reserved_bytes` bigint NOT NULL,
	`created_at` bigint NOT NULL,
	CONSTRAINT `inbound_admission_reservation_id` PRIMARY KEY(`reservation_id`)
);
--> statement-breakpoint
CREATE INDEX `inbound_admission_day_idx` ON `inbound_admission` (`day_key`);--> statement-breakpoint
CREATE INDEX `inbound_admission_raw_idx` ON `inbound_admission` (`raw_r2_key`);