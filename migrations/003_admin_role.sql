-- 003: user roles. Adds admin.role ('admin' | 'trip_assigner'; the values live in src/core/roles.ts).
-- Every existing row becomes 'admin' through the column default, so current logins keep full access.
-- Safe for the legacy PHP app: it only runs `SELECT * FROM admin WHERE email = ? AND password = ?` (index.php)
-- and never INSERTs into admin, so an extra defaulted column changes nothing for it.
-- Apply BEFORE deploying a backend that reads admin.role (login would fail with "Unknown column 'role'").
-- Idempotent: the column is added only when missing (MySQL 8 has no ADD COLUMN IF NOT EXISTS).
SET @prl_has_role := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admin' AND COLUMN_NAME = 'role'
);
SET @prl_sql := IF(@prl_has_role = 0,
  'ALTER TABLE `admin` ADD COLUMN `role` VARCHAR(30) NOT NULL DEFAULT ''admin''',
  'DO 0');
PREPARE prl_stmt FROM @prl_sql;
EXECUTE prl_stmt;
DEALLOCATE PREPARE prl_stmt;
SET @prl_has_role := NULL, @prl_sql := NULL;
