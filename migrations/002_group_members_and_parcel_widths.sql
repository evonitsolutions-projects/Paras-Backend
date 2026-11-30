-- 002: (a) customer/group membership join table, (b) widen tiny legacy parcel columns.
-- Widening only: the legacy PHP app keeps working, existing data is untouched.

-- Legacy rows contain zero dates ('0000-00-00' in parcel.CompletionDate). Rebuilding the table under the default
-- strict mode rejects them, so relax only the zero-date checks for this session. Data is kept as it is.
SET SESSION sql_mode = REPLACE(REPLACE(@@SESSION.sql_mode, 'NO_ZERO_DATE', ''), 'NO_ZERO_IN_DATE', '');

-- (a) The legacy add_cust_in_grp table is parcel-based (parcel_id NOT NULL) and cannot hold (group, customer) pairs.
CREATE TABLE IF NOT EXISTS `customer_group_member` (
  `group_id` INT NOT NULL,
  `customer_id` INT NOT NULL,
  PRIMARY KEY (`group_id`, `customer_id`),
  KEY `idx_cgm_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- (b) parcel: material 'Steel Pipes,Rice Bags,' did not fit varchar(20); freight/hamali were varchar(5).
ALTER TABLE `parcel`
  MODIFY `to_full_name` VARCHAR(50) NOT NULL,
  MODIFY `material` VARCHAR(100) NOT NULL,
  MODIFY `no_of_package` VARCHAR(30) NOT NULL,
  MODIFY `weight` VARCHAR(10) NOT NULL,
  MODIFY `freight_charges` VARCHAR(10) NOT NULL,
  MODIFY `hamali` VARCHAR(10) NOT NULL;
