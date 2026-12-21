CREATE TABLE IF NOT EXISTS rename_journal (
  id TEXT PRIMARY KEY NOT NULL,
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  old_title TEXT NOT NULL,
  new_title TEXT NOT NULL,
  pending_source_ids TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
