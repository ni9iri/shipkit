-- Migration number: 0001
-- The small admin's example table, edited at /admin/ (src/lib/admin/notes.ts).
CREATE TABLE notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  body TEXT NOT NULL DEFAULT '' CHECK (length(body) <= 5000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL
);

CREATE INDEX notes_by_pinned_and_updated ON notes (pinned DESC, updated_at DESC);
