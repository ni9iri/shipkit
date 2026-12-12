-- Migration number: {{number}}
-- The inquiry form's submissions, stored before each is emailed and listed at /admin/inquiries/
-- (src/lib/admin/inquiries.ts).
CREATE TABLE inquiries (
  id TEXT PRIMARY KEY,
  received_at TEXT NOT NULL,
  locale TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  topic TEXT NOT NULL,
  message TEXT NOT NULL
);

CREATE INDEX inquiries_by_received ON inquiries (received_at DESC);
