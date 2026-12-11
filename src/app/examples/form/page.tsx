import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FormExample } from "./FormExample";

export const metadata: Metadata = { title: "Form example", robots: { index: false } };

// A working sample of the form wrapper in src/components/form, for `next dev` and
// the smoke test only. Production builds answer 404.
export default function FormExamplePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <FormExample />;
}
