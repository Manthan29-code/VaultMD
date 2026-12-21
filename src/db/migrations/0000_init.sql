CREATE TABLE IF NOT EXISTS folders (
  id TEXT PRIMARY KEY NOT NULL,
  parent_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS idx_folders_sibling_name
  ON folders(COALESCE(parent_id, ''), lower(trim(name)));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY NOT NULL,
  folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  title_key TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  missing_file INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_notes_folder_id ON notes(folder_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_notes_deleted_at ON notes(deleted_at);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS idx_notes_title_key_active
  ON notes(title_key)
  WHERE deleted_at IS NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY NOT NULL,
  file_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS note_assets (
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  PRIMARY KEY (note_id, asset_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS note_links (
  source_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  target_id TEXT REFERENCES notes(id) ON DELETE SET NULL,
  target_title TEXT NOT NULL,
  PRIMARY KEY (source_id, target_title)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_note_links_target_id ON note_links(target_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS note_tags (
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (note_id, tag_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS pending_deletes (
  path TEXT PRIMARY KEY NOT NULL,
  created_at INTEGER NOT NULL
);
