-- Run once on the SQLite schema with the time_entry_category join table.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;
ALTER TABLE time_entry ADD COLUMN category_id TEXT REFERENCES forge_category(id) ON DELETE RESTRICT;
UPDATE time_entry
SET category_id = (
  SELECT MIN(category_id) FROM time_entry_category WHERE entry_id = time_entry.id
);
DROP TABLE time_entry_category;
CREATE INDEX time_entry_category_id ON time_entry(category_id);
COMMIT;
