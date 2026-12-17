-- 005: money a driver collects from a consignee when delivering a parcel (cash or UPI).
-- New table only: no existing table is changed. The driver app writes it through POST /api/driver/parcels/:id/payments,
-- which also updates parcel.amt_paid / amt_pending / status_of_amount / isPaid in the same transaction.
--   mode            'cash' or 'upi'
--   transaction_no  UPI reference typed by the driver (optional when a screenshot is attached)
--   screenshot      file name under <UPLOAD_DIR>/payments (never a path)
-- Safe to run again. BACK UP THE DATABASE BEFORE RUNNING.

CREATE TABLE IF NOT EXISTS `driver_payment` (
  `id` INT(10) NOT NULL AUTO_INCREMENT,
  `parcel_id` INT(10) NOT NULL,
  `emp_id` INT(10) NOT NULL,
  `mode` VARCHAR(10) NOT NULL,
  `amount` DECIMAL(10,2) NOT NULL,
  `transaction_no` VARCHAR(60) NULL,
  `screenshot` VARCHAR(100) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_driver_payment_parcel` (`parcel_id`),
  KEY `idx_driver_payment_emp_date` (`emp_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
