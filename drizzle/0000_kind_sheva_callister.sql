CREATE TABLE `demos` (
	`id` text PRIMARY KEY NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`demo` text NOT NULL,
	`slot` text,
	`label` text NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `requests` (
	`id` text PRIMARY KEY NOT NULL,
	`demo` text NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`area` text NOT NULL,
	`date` text NOT NULL,
	`start` text NOT NULL,
	`end` text NOT NULL,
	`budget` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `slots` (
	`id` text PRIMARY KEY NOT NULL,
	`demo` text NOT NULL,
	`business` text NOT NULL,
	`service` text NOT NULL,
	`category` text NOT NULL,
	`area` text NOT NULL,
	`date` text NOT NULL,
	`time` text NOT NULL,
	`duration` integer NOT NULL,
	`price` integer NOT NULL,
	`original` integer NOT NULL,
	`status` text NOT NULL,
	`customer` text,
	`hold` text,
	`hold_until` integer,
	`checkout` text,
	`payment` text,
	`mode` text,
	`refund` text,
	`connected` integer DEFAULT 0 NOT NULL
);
