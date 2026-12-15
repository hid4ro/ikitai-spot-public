-- Stage 1 of the service-master migration (subtask 1420): the
-- ridden-lines ledger gains the ride state and section fields.
-- ride_state is 'unknown' | 'partial' | 'full' (see
-- shared/service-master.ts): unknown means the record pins down no
-- section, partial means the from/to stations below are the section
-- actually ridden, full means the whole service. Stations are N02
-- station group codes (N02_005g) with their names alongside.
-- service_id links the row to its service-master entry; master_version
-- records the master version the ride was cut at (full rides keep
-- theirs, so a later extension never claims an unridden stretch).
ALTER TABLE `ridden_lines` ADD COLUMN `service_id` text;
--> statement-breakpoint
ALTER TABLE `ridden_lines` ADD COLUMN `ride_state` text DEFAULT 'unknown' NOT NULL;
--> statement-breakpoint
ALTER TABLE `ridden_lines` ADD COLUMN `from_station_id` text;
--> statement-breakpoint
ALTER TABLE `ridden_lines` ADD COLUMN `from_station_name` text;
--> statement-breakpoint
ALTER TABLE `ridden_lines` ADD COLUMN `to_station_id` text;
--> statement-breakpoint
ALTER TABLE `ridden_lines` ADD COLUMN `to_station_name` text;
--> statement-breakpoint
ALTER TABLE `ridden_lines` ADD COLUMN `master_version` text;
