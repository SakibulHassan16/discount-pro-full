-- Run this in phpMyAdmin's SQL tab on your existing discount_pro database.
-- Adds an admin flag to the users table. Safe to run - only adds a column.

ALTER TABLE users ADD COLUMN is_admin BOOLEAN DEFAULT FALSE;

-- After running this, make YOURSELF an admin by going to:
-- discount_pro -> users table -> find your row -> Edit
-- -> set is_admin to 1 -> Go
