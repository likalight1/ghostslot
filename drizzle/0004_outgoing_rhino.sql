CREATE TABLE `slot_links` (
	`token` text PRIMARY KEY NOT NULL,
	`slot` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `slot_links_slot_unique` ON `slot_links` (`slot`);