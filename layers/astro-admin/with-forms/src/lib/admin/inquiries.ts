import type { Inquiry } from '../inquiry/fields.ts';
import type { Database } from './database.ts';
import { adminDatabase } from './database.ts';

// The inquiry form's submissions in D1 (`migrations/*_inquiries.sql`), listed at /admin/inquiries/.

/**
 * The inquiry form's `store` (src/lib/inquiry/handle.ts): keeps each verified inquiry before it is
 * emailed. It reads the binding per inquiry, so a Worker without one fails the submission with
 * "unavailable" instead of failing the route.
 */
export const inquiryStore =
  (env: { DB?: unknown }) =>
  async (inquiry: Inquiry): Promise<void> => {
    await adminDatabase(env)
      .prepare(
        'INSERT INTO inquiries (id, received_at, locale, name, email, phone, topic, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        inquiry.id,
        inquiry.receivedAt,
        inquiry.locale,
        inquiry.name,
        inquiry.email,
        inquiry.phone ?? null,
        inquiry.topic,
        inquiry.message,
      )
      .run();
  };

export interface StoredInquiry {
  id: string;
  receivedAt: string;
  locale: string;
  name: string;
  email: string;
  phone?: string;
  topic: string;
  message: string;
}

interface InquiryRow {
  id: string;
  received_at: string;
  locale: string;
  name: string;
  email: string;
  phone: string | null;
  topic: string;
  message: string;
}

/** The newest inquiries first; at most `limit`. */
export async function listInquiries(db: Database, limit = 100): Promise<StoredInquiry[]> {
  const { results } = await db
    .prepare(
      'SELECT id, received_at, locale, name, email, phone, topic, message FROM inquiries ORDER BY received_at DESC, id LIMIT ?',
    )
    .bind(limit)
    .all<InquiryRow>();
  return results.map((row) => ({
    id: row.id,
    receivedAt: row.received_at,
    locale: row.locale,
    name: row.name,
    email: row.email,
    ...(row.phone !== null && { phone: row.phone }),
    topic: row.topic,
    message: row.message,
  }));
}
