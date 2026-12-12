/** Why a request body could not be read as a form. */
export type BodyError = 'too-large' | 'unreadable';

/**
 * Reads a form body, stopping as soon as it passes maxBytes. Content-Length alone is not enough:
 * a chunked request has none, and would otherwise be read in full before any limit applied.
 */
export async function readFormCapped(request: Request, maxBytes: number): Promise<FormData | BodyError> {
  if (Number(request.headers.get('Content-Length') ?? 0) > maxBytes) return 'too-large';
  if (request.body === null) return 'unreadable';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return 'too-large';
    }
    chunks.push(value);
  }
  const headers = new Headers();
  const type = request.headers.get('Content-Type');
  if (type !== null) headers.set('Content-Type', type);
  try {
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return await new Response(bytes, { headers }).formData();
  } catch {
    return 'unreadable';
  }
}
