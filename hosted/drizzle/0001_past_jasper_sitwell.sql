CREATE TABLE `workspace_versions` (
	`revision` integer PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`beans` integer NOT NULL,
	`menus` integer NOT NULL,
	`labels` integer NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `versions_expiry` ON `workspace_versions` (`expires_at`);