import { describe, expect, it } from 'vitest';
import { readFormCapped } from '../src/lib/inquiry/body.ts';

const FORM = 'application/x-www-form-urlencoded';

/** A request whose body arrives in chunks with no Content-Length, as a chunked upload does. */
function chunked(chunks: string[], type = FORM): { request: Request; pulled: () => number } {
  let index = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index === chunks.length) return controller.close();
      controller.enqueue(new TextEncoder().encode(chunks[index++]));
    },
  });
  const request = new Request('https://example.com/api/inquiry', {
    method: 'POST',
    headers: { 'Content-Type': type },
    body,
    duplex: 'half',
  } as RequestInit);
  return { request, pulled: () => index };
}

describe('readFormCapped', () => {
  it('reads a form under the limit', async () => {
    const { request } = chunked(['name=Ada', '&email=ada%40example.com']);
    const form = await readFormCapped(request, 1024);
    expect(form).toBeInstanceOf(FormData);
    expect((form as FormData).get('email')).toBe('ada@example.com');
  });

  it('stops reading a chunked body as soon as it passes the limit', async () => {
    const { request, pulled } = chunked(Array.from({ length: 100 }, () => 'x'.repeat(1024)));
    expect(await readFormCapped(request, 4 * 1024)).toBe('too-large');
    expect(pulled()).toBeLessThan(10);
  });

  it('refuses a declared Content-Length over the limit without reading', async () => {
    const request = new Request('https://example.com/api/inquiry', {
      method: 'POST',
      headers: { 'Content-Type': FORM, 'Content-Length': '999999' },
      body: 'name=Ada',
    });
    expect(await readFormCapped(request, 1024)).toBe('too-large');
  });

  it('reports a body that is not a form as unreadable', async () => {
    const { request } = chunked(['{"name":"Ada"}'], 'application/json');
    expect(await readFormCapped(request, 1024)).toBe('unreadable');
  });
});
