-- Parcels a driver returned (could not deliver). Adds a new table only; no existing table or column changes.
-- Safe to run more than once. The parcel itself goes back to parcel_status 1 (unassigned) in the same transaction.
CREATE TABLE IF NOT EXISTS `parcel_return` (
  `id` INT(10) NOT NULL AUTO_INCREMENT,
  `parcel_id` INT(10) NOT NULL,
  `emp_id` INT(10) NOT NULL,
  `driver_name` VARCHAR(80) NOT NULL,
  `vehicle_id` INT(10) NULL,
  `vehicle_no` VARCHAR(30) NULL,
  `assigned_date` DATE NULL,
  `reason` VARCHAR(30) NOT NULL,
  `note` VARCHAR(255) NULL,
  `amt_collected` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `returned_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_parcel_return_parcel` (`parcel_id`),
  KEY `idx_parcel_return_emp_date` (`emp_id`, `returned_at`),
  KEY `idx_parcel_return_date` (`returned_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
