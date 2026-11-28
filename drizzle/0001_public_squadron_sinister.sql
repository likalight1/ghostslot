ALTER TABLE `slots` ADD `source` text DEFAULT 'partner' NOT NULL;--> statement-breakpoint
ALTER TABLE `slots` ADD `source_key` text;--> statement-breakpoint
ALTER TABLE `slots` ADD `checked_at` integer;