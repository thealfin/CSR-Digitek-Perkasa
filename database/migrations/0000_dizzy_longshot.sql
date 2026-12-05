CREATE TABLE `csr_lazis_contributions` (
	`record_id` text PRIMARY KEY NOT NULL,
	`lazis_name` text NOT NULL,
	`program_type` text NOT NULL,
	`amount_idr` integer NOT NULL,
	`disbursed_at` text NOT NULL,
	`receipt_reference` text NOT NULL,
	`is_verified` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`record_id`) REFERENCES `csr_records`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `csr_meal_schedules` (
	`record_id` text PRIMARY KEY NOT NULL,
	`batch_name` text NOT NULL,
	`scheduled_date` text NOT NULL,
	`scheduled_time` text NOT NULL,
	`distribution_point` text NOT NULL,
	`target_audience` text NOT NULL,
	`planned_portions` integer NOT NULL,
	`realized_portions` integer DEFAULT 0 NOT NULL,
	`schedule_status` text NOT NULL,
	`documentation_url` text,
	FOREIGN KEY (`record_id`) REFERENCES `csr_records`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `csr_media_attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_type` text NOT NULL,
	`owner_id` text NOT NULL,
	`kind` text NOT NULL,
	`visibility` text NOT NULL,
	`original_filename` text NOT NULL,
	`file_key` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`uploaded_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_csr_media_owner` ON `csr_media_attachments` (`owner_type`,`owner_id`);--> statement-breakpoint
CREATE TABLE `csr_qurban_animals` (
	`record_id` text PRIMARY KEY NOT NULL,
	`hijri_year` text NOT NULL,
	`animal_type` text NOT NULL,
	`animal_count` integer NOT NULL,
	`weight_class` text NOT NULL,
	`distribution_location` text NOT NULL,
	`estimated_packages` integer NOT NULL,
	`documentation_url` text,
	FOREIGN KEY (`record_id`) REFERENCES `csr_records`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `csr_records` (
	`id` text PRIMARY KEY NOT NULL,
	`category_code` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`region` text NOT NULL,
	`year` integer NOT NULL,
	`status` text NOT NULL,
	`total_beneficiaries` integer DEFAULT 0 NOT NULL,
	`cover_image_url` text,
	`published_at` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_csr_records_category_status` ON `csr_records` (`category_code`,`status`);--> statement-breakpoint
CREATE INDEX `idx_csr_records_year_region` ON `csr_records` (`year`,`region`);--> statement-breakpoint
CREATE TABLE `csr_sarpras_assets` (
	`record_id` text PRIMARY KEY NOT NULL,
	`item_name` text NOT NULL,
	`unit_count` integer NOT NULL,
	`asset_category` text NOT NULL,
	`recipient_institution` text NOT NULL,
	`handover_date` text NOT NULL,
	`condition_status` text NOT NULL,
	`documentation_url` text,
	FOREIGN KEY (`record_id`) REFERENCES `csr_records`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `csr_submission_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`actor_user_id` text NOT NULL,
	`from_status` text,
	`to_status` text NOT NULL,
	`note` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `csr_submissions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_csr_submission_logs_submission` ON `csr_submission_logs` (`submission_id`);--> statement-breakpoint
CREATE TABLE `csr_submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_code` text NOT NULL,
	`applicant_user_id` text NOT NULL,
	`organization_name` text NOT NULL,
	`category_code` text NOT NULL,
	`title` text NOT NULL,
	`background` text NOT NULL,
	`location` text NOT NULL,
	`region` text NOT NULL,
	`requested_amount_idr` integer DEFAULT 0 NOT NULL,
	`requested_quantity` integer DEFAULT 1 NOT NULL,
	`target_beneficiaries` integer DEFAULT 1 NOT NULL,
	`category_metadata_json` text DEFAULT '{}' NOT NULL,
	`status` text NOT NULL,
	`admin_note` text,
	`converted_record_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`applicant_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`converted_record_id`) REFERENCES `csr_records`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `csr_submissions_submission_code_unique` ON `csr_submissions` (`submission_code`);--> statement-breakpoint
CREATE INDEX `idx_csr_submissions_applicant` ON `csr_submissions` (`applicant_user_id`);--> statement-breakpoint
CREATE INDEX `idx_csr_submissions_status` ON `csr_submissions` (`status`,`category_code`);--> statement-breakpoint
CREATE TABLE `csr_teacher_subsidies` (
	`record_id` text PRIMARY KEY NOT NULL,
	`honorific` text NOT NULL,
	`teacher_full_name` text NOT NULL,
	`institution_name` text NOT NULL,
	`teaching_field` text NOT NULL,
	`subsidy_period` text NOT NULL,
	`subsidy_status` text NOT NULL,
	`subsidy_scheme` text NOT NULL,
	`monthly_amount_idr` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`record_id`) REFERENCES `csr_records`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`full_name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text NOT NULL,
	`applicant_type` text,
	`organization_name` text,
	`is_verified` integer DEFAULT 1 NOT NULL,
	`is_suspended` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);