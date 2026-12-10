import { experimental_AstroContainer } from 'astro/container';
import { describe, expect, it } from 'vitest';
import JsonLd from '../src/components/JsonLd.astro';

describe('JsonLd', () => {
  it('escapes closing script tags so untrusted strings cannot break out of the JSON-LD block', async () => {
    const container = await experimental_AstroContainer.create();
    const payload = {
      '@context': 'https://schema.org',
      name: '</script><script>alert(1)</script>',
    };

    const html = await container.renderToString(JsonLd, { props: { data: payload } });
    const closingTags = html.match(/<\/script>/gi) ?? [];
    expect(closingTags).toHaveLength(1);
    expect(html).toContain('\\u003c/script>');

    const match = html.match(/<script[^>]*>([\s\S]*)<\/script>/i);
    expect(match).not.toBeNull();
    expect(JSON.parse(match?.[1] ?? '')).toEqual(payload);
  });
});
