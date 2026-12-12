import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminDatabase } from '../src/lib/admin/database.ts';
import {
  createNote,
  deleteNote,
  getNote,
  listNotes,
  type NoteInput,
  noteId,
  parseNote,
  updateNote,
} from '../src/lib/admin/notes.ts';
import { type LocalD1, localD1 } from './support/local-d1.ts';

// The notes screen's queries on a real local D1 database, with migrations/ applied.

let d1: LocalD1;
beforeAll(async () => {
  d1 = await localD1();
}, 60_000);
afterAll(() => d1?.dispose());
beforeEach(async () => {
  await d1.db.prepare('DELETE FROM notes').run();
});

const NOTE: NoteInput = { title: 'Call the printer', body: 'About the spring flyers.', status: 'open', pinned: false };
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

describe('the notes queries', () => {
  it('creates a note and reads it back', async () => {
    const id = await createNote(d1.db, NOTE, 'owner@example.com', new Date('2026-12-01T09:30:00Z'));
    expect(await getNote(d1.db, id)).toEqual({
      id,
      ...NOTE,
      createdAt: '2026-12-01T09:30:00.000Z',
      updatedAt: '2026-12-01T09:30:00.000Z',
      updatedBy: 'owner@example.com',
    });
    expect(await getNote(d1.db, id + 1)).toBeUndefined();
  });

  it('lists pinned notes first, then the most recently saved', async () => {
    const older = await createNote(d1.db, { ...NOTE, title: 'Older' }, 'a', new Date('2026-12-01T00:00:00Z'));
    const newer = await createNote(d1.db, { ...NOTE, title: 'Newer' }, 'a', new Date('2026-12-02T00:00:00Z'));
    const pinned = await createNote(
      d1.db,
      { ...NOTE, title: 'Pinned', pinned: true },
      'a',
      new Date('2026-11-01T00:00:00Z'),
    );
    expect((await listNotes(d1.db)).map((note) => note.id)).toEqual([pinned, newer, older]);
  });

  it('updates a note and records who saved it', async () => {
    const id = await createNote(d1.db, NOTE, 'owner@example.com', new Date('2026-12-01T09:30:00Z'));
    const saved = await updateNote(
      d1.db,
      id,
      { ...NOTE, status: 'done', pinned: true },
      'editor@example.com',
      new Date('2026-12-02T10:00:00Z'),
    );
    expect(saved).toBe(true);
    expect(await getNote(d1.db, id)).toMatchObject({
      status: 'done',
      pinned: true,
      createdAt: '2026-12-01T09:30:00.000Z',
      updatedAt: '2026-12-02T10:00:00.000Z',
      updatedBy: 'editor@example.com',
    });
    expect(await updateNote(d1.db, id + 1, NOTE, 'a')).toBe(false);
  });

  it('deletes a note once', async () => {
    const id = await createNote(d1.db, NOTE, 'a');
    expect(await deleteNote(d1.db, id)).toBe(true);
    expect(await deleteNote(d1.db, id)).toBe(false);
    expect(await listNotes(d1.db)).toEqual([]);
  });

  it('stores text that looks like SQL as text', async () => {
    const title = "x'); DROP TABLE notes; --";
    const id = await createNote(d1.db, { ...NOTE, title, body: '" OR 1=1 --' }, "o'brien@example.com");
    expect(await getNote(d1.db, id)).toMatchObject({ title, body: '" OR 1=1 --', updatedBy: "o'brien@example.com" });
    expect(await listNotes(d1.db)).toHaveLength(1);
  });

  it('has a schema that refuses what the form would refuse', async () => {
    const insert = (status: string, title: string) =>
      d1.db
        .prepare(
          'INSERT INTO notes (title, body, status, pinned, created_at, updated_at, updated_by) VALUES (?, ?, ?, 0, ?, ?, ?)',
        )
        .bind(title, '', status, 'now', 'now', 'a')
        .run();
    await expect(insert('archived', 'Title')).rejects.toThrow(/CHECK constraint/);
    await expect(insert('open', '')).rejects.toThrow(/CHECK constraint/);
  });

  it('builds no query from strings: every value is bound', () => {
    const dir = new URL('../src/lib/admin/', import.meta.url);
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.ts'))) {
      const source = readFileSync(new URL(file, dir), 'utf8');
      expect(source, file).not.toMatch(/\.prepare\(\s*`/);
      expect(source, file).not.toMatch(/\.prepare\([^)]*\+/);
    }
  });
});

describe('the note form', () => {
  it('accepts a valid note, trimming it', () => {
    expect(parseNote(form({ title: '  Call  ', body: ' Soon ', status: 'done', pinned: 'yes' }))).toEqual({
      ok: true,
      note: { title: 'Call', body: 'Soon', status: 'done', pinned: true },
    });
    expect(parseNote(form({ title: 'Call', status: 'open' }))).toEqual({
      ok: true,
      note: { title: 'Call', body: '', status: 'open', pinned: false },
    });
  });

  it('names every invalid field, and keeps what was typed', () => {
    expect(parseNote(form({ title: ' ', body: 'b'.repeat(5001), status: 'archived', pinned: 'yes' }))).toEqual({
      ok: false,
      invalid: ['title', 'body', 'status'],
      values: { title: '', body: 'b'.repeat(5001), status: 'archived', pinned: true },
    });
    expect(parseNote(form({ title: 't'.repeat(121), status: 'open' }))).toMatchObject({
      ok: false,
      invalid: ['title'],
    });
  });

  it('reads note ids from the route strictly', () => {
    expect(noteId('42')).toBe(42);
    for (const bad of [undefined, '', '0', '-1', '1.5', '01', '1e3', '42abc', '99999999999999999']) {
      expect(noteId(bad), String(bad)).toBeUndefined();
    }
  });

  it('needs the DB binding', () => {
    expect(() => adminDatabase({})).toThrow(/D1 binding named DB/);
    expect(adminDatabase({ DB: d1.db })).toBe(d1.db);
  });
});
