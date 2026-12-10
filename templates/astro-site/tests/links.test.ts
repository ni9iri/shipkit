import { describe, expect, it } from 'vitest';
import { fetchHtml, fetchPath } from './support/http.ts';
import { builtPages, internalPath, UNKNOWN_PATH } from './support/pages.ts';

const REFS = 'a[href], link[href], img[src], script[src], source[src]';

describe('internal links and assets', () => {
  const pages = [...builtPages(), UNKNOWN_PATH];

  it('finds the built pages', () => {
    expect(pages).toContain('/');
  });

  for (const page of pages) {
    it(`every internal href and src on ${page} resolves`, async () => {
      const { response, $ } = await fetchHtml(page);
      const pageUrl = new URL(response.url || page, response.url);
      const refs = $(REFS)
        .toArray()
        .map((el) => $(el).attr('href') ?? $(el).attr('src') ?? '');
      const paths = [...new Set(refs.map((ref) => internalPath(ref, pageUrl)))].filter((p) => p !== undefined);

      const broken: string[] = [];
      for (const path of paths) {
        const target = await fetchPath(path, { redirect: 'follow' });
        await target.arrayBuffer();
        if (target.status !== 200) broken.push(`${path} → ${target.status}`);
      }
      expect(broken).toEqual([]);
    });
  }
});
