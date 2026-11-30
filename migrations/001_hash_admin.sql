-- 001: make admin.password wide enough for bcrypt hashes (60 chars; 255 leaves room for future algorithms).
-- Safe for the legacy PHP app: existing plaintext values are kept as-is until hashed.
-- After applying, run `npm run db:hash-admin` once to bcrypt any remaining plaintext passwords.
-- NOTE: once hashed, the legacy PHP login (plaintext compare) no longer works for that admin.
ALTER TABLE `admin` MODIFY `password` VARCHAR(255) NOT NULL;
