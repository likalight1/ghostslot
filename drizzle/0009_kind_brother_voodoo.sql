CREATE TABLE `email_outbox` (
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
CREATE TABLE `email_subscriptions` (
	`request` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`consented_at` integer,
	`unsubscribe_token` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_subscriptions_unsubscribe_token_unique` ON `email_subscriptions` (`unsubscribe_token`);