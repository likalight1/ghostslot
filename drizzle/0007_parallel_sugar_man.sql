CREATE TABLE `business_profiles` (
	`demo` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`area` text NOT NULL,
	`public_token` text NOT NULL,
	`recovery_hash` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `business_profiles_public_token_unique` ON `business_profiles` (`public_token`);--> statement-breakpoint
CREATE UNIQUE INDEX `business_profiles_recovery_hash_unique` ON `business_profiles` (`recovery_hash`);--> statement-breakpoint
CREATE TABLE `services` (
	`id` text PRIMARY KEY NOT NULL,
	`demo` text NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`duration` integer NOT NULL,
	`price` integer NOT NULL,
	`active` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
ALTER TABLE `requests` ADD `service_id` text;--> statement-breakpoint
ALTER TABLE `requests` ADD `consent_at` integer;--> statement-breakpoint
ALTER TABLE `requests` ADD `active` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `requests` ADD `customer_token` text;--> statement-breakpoint
CREATE UNIQUE INDEX `requests_customer_token_unique` ON `requests` (`customer_token`);--> statement-breakpoint
ALTER TABLE `slots` ADD `service_id` text;