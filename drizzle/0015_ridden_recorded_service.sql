-- Keep the service that supplied the ride independently of the active link.
ALTER TABLE `ridden_lines` ADD COLUMN `recorded_service_id` text;
--> statement-breakpoint
ALTER TABLE `ridden_line_sections` ADD COLUMN `recorded_service_id` text;
--> statement-breakpoint
-- Link confirmations always wrote 'explicit', as did some registrations.
-- For the remaining primary sections, only the saved link on a row that
-- has never been manually reviewed can be carried forward as the original.
UPDATE `ridden_lines`
SET `recorded_service_id` = `service_id`
WHERE `recorded_service_id` IS NULL
  AND `service_id` IS NOT NULL
  AND (`service_link_source` IS NULL OR `service_link_source` = 'auto')
  AND (`ride_state` = 'full' OR (
    `ride_state` = 'partial' AND `from_station_id` IS NOT NULL AND `to_station_id` IS NOT NULL
  ));
--> statement-breakpoint
-- A named block carries its own service evidence. Blockless sections can
-- inherit the parent link only when it has never been manually reviewed.
UPDATE `ridden_line_sections` AS section
SET `recorded_service_id` = line.service_id
FROM `ridden_lines` AS line
WHERE section.ridden_line_id = line.id
  AND section.block_id IS NULL
  AND line.service_id IS NOT NULL
  AND (line.service_link_source IS NULL OR line.service_link_source = 'auto');
