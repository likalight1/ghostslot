CREATE TABLE `auto_campaigns` (
	`slot` text PRIMARY KEY NOT NULL,
	`status` text NOT NULL,
	`window_seconds` integer NOT NULL,
	`paused_at` integer,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `auto_offers` (
	`id` text PRIMARY KEY NOT NULL,
	`slot` text NOT NULL,
	`request` text NOT NULL,
	`name` text NOT NULL,
	`position` integer NOT NULL,
	`status` text NOT NULL,
	`token` text NOT NULL,
	`expires_at` integer,
	`reason` text,
	`hold` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `auto_offers_token_unique` ON `auto_offers` (`token`);--> statement-breakpoint
CREATE UNIQUE INDEX `auto_offer_request_identity` ON `auto_offers` (`slot`,`request`);