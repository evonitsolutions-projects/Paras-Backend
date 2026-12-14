-- 004: `admin` becomes `emp_password`, the single store for login passwords.
--   role 'admin'          emp_id is NULL (an admin is not an employee)
--   role 'trip_assigner'  emp_id -> employee.emp_id
--   role 'driver'         emp_id -> employee.emp_id
-- A read-only view named `admin` (admin rows only, `username` shown as `email`) keeps the legacy PHP login working:
-- index.php only runs `SELECT * FROM admin WHERE email = ? AND password = ?`.
-- Needs 001 and 003 first. BACK UP THE DATABASE BEFORE RUNNING. Safe to run again.

SET @prl := (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'emp_password');
SET @prl_sql := IF(@prl = 0, 'RENAME TABLE `admin` TO `emp_password`', 'DO 0');
PREPARE prl_stmt FROM @prl_sql; EXECUTE prl_stmt; DEALLOCATE PREPARE prl_stmt;

SET @prl := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'emp_password' AND COLUMN_NAME = 'username');
SET @prl_sql := IF(@prl = 0, 'ALTER TABLE `emp_password` CHANGE `email` `username` VARCHAR(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL', 'DO 0');
PREPARE prl_stmt FROM @prl_sql; EXECUTE prl_stmt; DEALLOCATE PREPARE prl_stmt;

-- Fails (and changes nothing) if two existing rows share a username: remove the duplicate and run again.
SET @prl := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'emp_password' AND COLUMN_NAME = 'emp_id');
SET @prl_sql := IF(@prl = 0,
  'ALTER TABLE `emp_password`
     ADD COLUMN `emp_id` INT(10) NULL AFTER `id`,
     ADD UNIQUE KEY `uq_emp_password_emp` (`emp_id`),
     ADD UNIQUE KEY `uq_emp_password_username` (`username`),
     ADD CONSTRAINT `fk_emp_password_emp` FOREIGN KEY (`emp_id`) REFERENCES `employee` (`emp_id`) ON DELETE CASCADE',
  'DO 0');
PREPARE prl_stmt FROM @prl_sql; EXECUTE prl_stmt; DEALLOCATE PREPARE prl_stmt;
SET @prl := NULL, @prl_sql := NULL;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW `admin` AS
  SELECT `id`, `username` AS `email`, `password`, `role` FROM `emp_password` WHERE `role` = 'admin';
