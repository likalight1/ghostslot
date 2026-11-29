CREATE TABLE `deposit_rescues` (
	`slot` text PRIMARY KEY NOT NULL,
	`customer_token` text NOT NULL,
	`deposit` integer NOT NULL,
	`mode` text NOT NULL,
	`status` text NOT NULL,
	`payment` text,
	`refund` text,
	`refund_attempt` integer DEFAULT 0 NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `deposit_rescues_customer_token_unique` ON `deposit_rescues` (`customer_token`);