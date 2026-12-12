import type { Database } from './database.ts';

// The admin's example screen: notes kept in D1 (`migrations/0001_notes.sql`). Copy its shape for
// a real table. Every query binds its values; none is built from strings.

export const NOTE_STATUSES = ['open', 'done'] as const;
export type NoteStatus = (typeof NOTE_STATUSES)[number];

/** The form's fields, in the order the form shows them and the error summary lists them. */
export const NOTE_FIELDS = ['title', 'body', 'status', 'pinned'] as const;
export type NoteField = (typeof NOTE_FIELDS)[number];

export const NOTE_LIMITS = { title: 120, body: 5000 } as const;

/** What the form posts, sent back into it when the server re-renders it. */
export interface NoteValues {
  title: string;
  body: string;
  status: string;
  pinned: boolean;
}

export interface NoteInput {
  title: string;
  body: string;
  status: NoteStatus;
  pinned: boolean;
}

export interface Note extends NoteInput {
  id: number;
  createdAt: string;
  updatedAt: string;
  /** The Access identity that last saved it. */
  updatedBy: string;
}

export type ParsedNote = { ok: true; note: NoteInput } | { ok: false; invalid: NoteField[]; values: NoteValues };

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
};

const isStatus = (value: string): value is NoteStatus => (NOTE_STATUSES as readonly string[]).includes(value);

/** Validates a posted note. The form sets the same limits, but nothing trusts them. */
export function parseNote(form: FormData): ParsedNote {
  const values: NoteValues = {
    title: text(form, 'title'),
    body: text(form, 'body'),
    status: text(form, 'status'),
    pinned: text(form, 'pinned') === 'yes',
  };
  const { title, body, status, pinned } = values;
  const invalid = NOTE_FIELDS.filter(
    (field) =>
      ({
        title: title.length === 0 || title.length > NOTE_LIMITS.title,
        body: body.length > NOTE_LIMITS.body,
        status: !isStatus(status),
        pinned: false,
      })[field],
  );
  if (!isStatus(status) || invalid.length > 0) return { ok: false, invalid, values };
  return { ok: true, note: { title, body, status, pinned } };
}

/** A note id from a route parameter: a positive integer, or nothing. */
export function noteId(param: string | undefined): number | undefined {
  if (param === undefined || !/^[1-9][0-9]{0,15}$/.test(param)) return undefined;
  const id = Number(param);
  return Number.isSafeInteger(id) ? id : undefined;
}

interface NoteRow {
  id: number;
  title: string;
  body: string;
  status: NoteStatus;
  pinned: number;
  created_at: string;
  updated_at: string;
  updated_by: string;
}

const toNote = (row: NoteRow): Note => ({
  id: row.id,
  title: row.title,
  body: row.body,
  status: row.status,
  pinned: row.pinned === 1,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  updatedBy: row.updated_by,
});

/** Pinned notes first, then the most recently saved; at most 200. */
export async function listNotes(db: Database): Promise<Note[]> {
  const { results } = await db
    .prepare(
      'SELECT id, title, body, status, pinned, created_at, updated_at, updated_by FROM notes ORDER BY pinned DESC, updated_at DESC, id DESC LIMIT ?',
    )
    .bind(200)
    .all<NoteRow>();
  return results.map(toNote);
}

export async function getNote(db: Database, id: number): Promise<Note | undefined> {
  const row = await db
    .prepare('SELECT id, title, body, status, pinned, created_at, updated_at, updated_by FROM notes WHERE id = ?')
    .bind(id)
    .first<NoteRow>();
  return row === null ? undefined : toNote(row);
}

/** Saves a new note and returns its id. */
export async function createNote(db: Database, note: NoteInput, by: string, now = new Date()): Promise<number> {
  const at = now.toISOString();
  const { meta } = await db
    .prepare(
      'INSERT INTO notes (title, body, status, pinned, created_at, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(note.title, note.body, note.status, note.pinned ? 1 : 0, at, at, by)
    .run();
  return meta.last_row_id;
}

/** Saves a note's new values; false when there is no such note. */
export async function updateNote(
  db: Database,
  id: number,
  note: NoteInput,
  by: string,
  now = new Date(),
): Promise<boolean> {
  const { meta } = await db
    .prepare(
      'UPDATE notes SET title = ?, body = ?, status = ?, pinned = ?, updated_at = ?, updated_by = ? WHERE id = ?',
    )
    .bind(note.title, note.body, note.status, note.pinned ? 1 : 0, now.toISOString(), by, id)
    .run();
  return meta.changes === 1;
}

/** Deletes a note; false when there was no such note. */
export async function deleteNote(db: Database, id: number): Promise<boolean> {
  const { meta } = await db.prepare('DELETE FROM notes WHERE id = ?').bind(id).run();
  return meta.changes === 1;
}
