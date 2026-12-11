// Lints snippets under virtual paths with the repo's real eslint.config.mjs, so the
// tests cover the rules and the file globs that switch them on.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ESLint } from "eslint";

const eslint = new ESLint({ cwd: new URL("..", import.meta.url).pathname });

async function astryxErrors(filePath, code) {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter((m) => m.ruleId?.startsWith("astryx/") || m.ruleId === "no-restricted-imports").map((m) => m.ruleId);
}

const button = `import { Button } from "@astryxdesign/core/Button";\n`;

test("no-style-props flags className, style and xstyle on Astryx components", async () => {
  const code = `${button}export const A = () => <><Button label="a" className="x" /><Button label="b" style={{}} /><Button label="c" xstyle={{}} /></>;`;
  assert.deepEqual(await astryxErrors("src/components/A.tsx", code), Array(3).fill("astryx/no-style-props"));
});

test("no-style-props follows renamed imports and control/container escape hatches", async () => {
  const code = `import { TextInput as T } from "@astryxdesign/core/TextInput";\nexport const A = () => <T label="a" value="" controlClassName="x" />;`;
  assert.deepEqual(await astryxErrors("src/components/form/A.tsx", code), ["astryx/no-style-props"]);
});

test("no-style-props leaves other elements alone", async () => {
  const code = `${button}export const A = () => <form className="x"><Button label="a" /></form>;`;
  assert.deepEqual(await astryxErrors("src/components/A.tsx", code), []);
});

test("no-layout-elements flags div and span in src/app and src/components only", async () => {
  const code = `export const A = () => <div><span>a</span></div>;`;
  assert.deepEqual(await astryxErrors("src/app/page.tsx", code), Array(2).fill("astryx/no-layout-elements"));
  assert.deepEqual(await astryxErrors("src/components/A.tsx", code), Array(2).fill("astryx/no-layout-elements"));
  assert.deepEqual(await astryxErrors("src/lib/a.tsx", code), []);
});

test("an exception is a disable-next-line comment with a reason", async () => {
  const ok = `export const A = () => (\n  // eslint-disable-next-line astryx/no-layout-elements -- third-party widget needs a host element\n  <div />\n);`;
  assert.deepEqual(await astryxErrors("src/components/A.tsx", ok), []);

  const noReason = ok.replace(" -- third-party widget needs a host element", "");
  assert.deepEqual(await astryxErrors("src/components/A.tsx", noReason), ["astryx/disable-needs-reason"]);

  const block = `/* eslint-disable astryx/no-layout-elements -- whole file */\nexport const A = () => <div />;`;
  assert.deepEqual(await astryxErrors("src/components/A.tsx", block), ["astryx/disable-needs-reason"]);
});

test("globals-css-first requires globals.css as the root layout's first import", async () => {
  const wrong = `import { Providers } from "./providers";\nimport "./globals.css";\nexport default Providers;`;
  assert.deepEqual(await astryxErrors("src/app/layout.tsx", wrong), ["astryx/globals-css-first"]);

  const right = `import "./globals.css";\nimport type { Metadata } from "next";\nimport { Providers } from "./providers";\nexport const m: Metadata = {};\nexport default Providers;`;
  assert.deepEqual(await astryxErrors("src/app/layout.tsx", right), []);
});

test("week-starts-on requires weekStartsOn on Astryx calendars", async () => {
  const code = `import { Calendar } from "@astryxdesign/core/Calendar";\nexport const A = () => <><Calendar /><Calendar weekStartsOn="mon" /></>;`;
  assert.deepEqual(await astryxErrors("src/components/A.tsx", code), ["astryx/week-starts-on"]);
});

test("TextInput, NumberInput and DateInput are imported only by the form wrapper", async () => {
  const code = `import { NumberInput } from "@astryxdesign/core/NumberInput";\nexport { NumberInput };`;
  assert.deepEqual(await astryxErrors("src/app/page.tsx", code), ["no-restricted-imports"]);
  assert.deepEqual(await astryxErrors("src/components/form/fields.tsx", code), []);
});
