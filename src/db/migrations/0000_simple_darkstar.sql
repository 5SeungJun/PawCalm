CREATE TABLE `med_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`medication_id` text NOT NULL,
	`pet_id` text NOT NULL,
	`scheduled_slot` text,
	`taken_at` text NOT NULL,
	`checked_by_name` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`is_synced` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`medication_id`) REFERENCES `medications`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pet_id`) REFERENCES `pets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_medlogs_slot` ON `med_logs` (`medication_id`,`scheduled_slot`);--> statement-breakpoint
CREATE TABLE `medications` (
	`id` text PRIMARY KEY NOT NULL,
	`pet_id` text NOT NULL,
	`name` text NOT NULL,
	`dosage` text,
	`schedule_times` text DEFAULT '[]' NOT NULL,
	`change_history` text DEFAULT '[]' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`is_synced` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`pet_id`) REFERENCES `pets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_meds_pet` ON `medications` (`pet_id`);--> statement-breakpoint
CREATE TABLE `pets` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text,
	`name` text NOT NULL,
	`species` text NOT NULL,
	`alert_threshold_bpm` integer DEFAULT 30 NOT NULL,
	`is_memorial` integer DEFAULT false NOT NULL,
	`memorial_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`is_synced` integer DEFAULT false NOT NULL,
	CONSTRAINT "pets_species_chk" CHECK("pets"."species" in ('dog', 'cat')),
	CONSTRAINT "pets_threshold_chk" CHECK("pets"."alert_threshold_bpm" between 10 and 80)
);
--> statement-breakpoint
CREATE TABLE `srr_records` (
	`id` text PRIMARY KEY NOT NULL,
	`pet_id` text NOT NULL,
	`bpm` integer NOT NULL,
	`duration_sec` integer,
	`tap_count` integer,
	`source` text DEFAULT 'tap' NOT NULL,
	`context_tags` text DEFAULT '[]' NOT NULL,
	`memo` text,
	`measured_by_name` text,
	`measured_at` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`is_synced` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`pet_id`) REFERENCES `pets`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "srr_duration_chk" CHECK("srr_records"."duration_sec" is null or "srr_records"."duration_sec" in (15, 30, 60)),
	CONSTRAINT "srr_bpm_chk" CHECK("srr_records"."bpm" between 1 and 200)
);
--> statement-breakpoint
CREATE INDEX `idx_srr_pet_measured` ON `srr_records` (`pet_id`,`measured_at`);