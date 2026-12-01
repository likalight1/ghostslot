ALTER TABLE `requests` ADD `contact_email` text;--> statement-breakpoint
CREATE INDEX `requests_contact_idx` ON `requests` (`demo`,`service_id`,`contact_email`);--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `address` text;--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `phone` text;--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `owner_email` text;
