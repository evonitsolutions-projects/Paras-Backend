-- 006: change log. One row per login and per create / update / delete a manager makes.
-- Also records which manager created each parcel: a manager only sees the parcels whose 'create' row carries their
-- id, so the parcel table itself does not change. Safe to run again. BACK UP THE DATABASE BEFORE RUNNING.

CREATE TABLE IF NOT EXISTS `audit_log` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `at`         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `actor_id`   INT NOT NULL,
  `actor_name` VARCHAR(150) NOT NULL,
  `actor_role` VARCHAR(30) NOT NULL,
  `action`     VARCHAR(20) NOT NULL,
  `entity`     VARCHAR(30) NOT NULL,
  `entity_id`  INT NULL,
  `summary`    VARCHAR(255) NOT NULL,
  `details`    MEDIUMTEXT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_audit_actor` (`actor_id`, `at`),
  KEY `ix_audit_entity` (`entity`, `entity_id`, `action`),
  KEY `ix_audit_at` (`at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
