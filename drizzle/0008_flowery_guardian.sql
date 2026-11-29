CREATE TABLE `inbound_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`received` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `job_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `notification_outbox` (
	`offer` text PRIMARY KEY NOT NULL,
	`request` text NOT NULL,
	`status` text NOT NULL,
	`provider_id` text,
	`error_code` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`lease_until` integer,
	`next_attempt` integer DEFAULT 0 NOT NULL,
	`created` integer NOT NULL,
	`updated` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notification_outbox_provider_id_unique` ON `notification_outbox` (`provider_id`);--> statement-breakpoint
CREATE TABLE `notification_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`status` text NOT NULL,
	`rank` integer NOT NULL,
	`error_code` text,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `whatsapp_subscriptions` (
	`request` text PRIMARY KEY NOT NULL,
	`phone` text,
	`consented_at` integer,
	`connected_at` integer,
	`last_inbound` integer
);
--> statement-breakpoint
CREATE TABLE `worker_state` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `auto_campaigns` ADD `last_tick` integer DEFAULT 0 NOT NULL;