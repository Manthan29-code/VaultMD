import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

export const folders = sqliteTable('folders', {
  id: text('id').primaryKey(),
  parentId: text('parent_id').references((): AnySQLiteColumn => folders.id, {
    onDelete: 'cascade',
  }),
  name: text('name').notNull(),
  pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const notes = sqliteTable(
  'notes',
  {
    id: text('id').primaryKey(),
    folderId: text('folder_id').references(() => folders.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    titleKey: text('title_key').notNull(),
    pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
    missingFile: integer('missing_file', { mode: 'boolean' }).notNull().default(false),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    deletedAt: integer('deleted_at'),
  },
  (table) => [
    index('idx_notes_folder_id').on(table.folderId),
    index('idx_notes_deleted_at').on(table.deletedAt),
    uniqueIndex('idx_notes_title_key_active')
      .on(table.titleKey)
      .where(sql`${table.deletedAt} IS NULL`),
  ],
);

export const assets = sqliteTable('assets', {
  id: text('id').primaryKey(),
  fileName: text('file_name').notNull(),
  mime: text('mime').notNull(),
  size: integer('size').notNull(),
  createdAt: integer('created_at').notNull(),
});

export const noteAssets = sqliteTable(
  'note_assets',
  {
    noteId: text('note_id')
      .notNull()
      .references(() => notes.id, { onDelete: 'cascade' }),
    assetId: text('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.noteId, table.assetId] })],
);

export const noteLinks = sqliteTable(
  'note_links',
  {
    sourceId: text('source_id')
      .notNull()
      .references(() => notes.id, { onDelete: 'cascade' }),
    targetId: text('target_id').references(() => notes.id, {
      onDelete: 'set null',
    }),
    targetTitle: text('target_title').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.sourceId, table.targetTitle] }),
    index('idx_note_links_target_id').on(table.targetId),
  ],
);

export const tags = sqliteTable('tags', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
});

export const noteTags = sqliteTable(
  'note_tags',
  {
    noteId: text('note_id')
      .notNull()
      .references(() => notes.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.noteId, table.tagId] })],
);

export const pendingDeletes = sqliteTable('pending_deletes', {
  path: text('path').primaryKey(),
  createdAt: integer('created_at').notNull(),
});

export const renameJournal = sqliteTable('rename_journal', {
  id: text('id').primaryKey(),
  noteId: text('note_id')
    .notNull()
    .references(() => notes.id, { onDelete: 'cascade' }),
  oldTitle: text('old_title').notNull(),
  newTitle: text('new_title').notNull(),
  pendingSourceIds: text('pending_source_ids').notNull(),
  createdAt: integer('created_at').notNull(),
});

export type FolderRow = typeof folders.$inferSelect;
export type NewFolderRow = typeof folders.$inferInsert;
export type NoteRow = typeof notes.$inferSelect;
export type NewNoteRow = typeof notes.$inferInsert;
export type AssetRow = typeof assets.$inferSelect;
export type RenameJournalRow = typeof renameJournal.$inferSelect;
