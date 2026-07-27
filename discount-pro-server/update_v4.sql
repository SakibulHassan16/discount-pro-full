-- Run this in phpMyAdmin's SQL tab on your existing discount_pro database.
-- Adds a blocked flag to users. Safe to run - only adds a column.

ALTER TABLE users ADD COLUMN is_blocked BOOLEAN DEFAULT FALSE;
