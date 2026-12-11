import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import astryx from "./eslint/astryx-rules.mjs";

// Astryx fields with workarounds in src/components/form; everything else imports the wrappers.
const WRAPPED_NAMES = ["TextInput", "NumberInput", "DateInput"];
const WRAPPER_MESSAGE =
  "Use the wrapper in @/components/form/fields: it applies the Astryx 0.7.22 workarounds listed in AGENTS.md.";
const WRAPPED_FIELDS = [
  ...WRAPPED_NAMES.map((name) => ({ name: `@astryxdesign/core/${name}`, message: WRAPPER_MESSAGE })),
  // The package root re-exports the same components.
  { name: "@astryxdesign/core", importNames: WRAPPED_NAMES, message: WRAPPER_MESSAGE },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { astryx },
    rules: {
      "astryx/no-style-props": "error",
      "astryx/week-starts-on": "error",
      "astryx/disable-needs-reason": "error",
      "no-restricted-imports": ["error", { paths: WRAPPED_FIELDS }],
    },
  },
  {
    files: ["src/app/**/*.tsx", "src/components/**/*.tsx"],
    rules: { "astryx/no-layout-elements": "error" },
  },
  {
    files: ["src/app/layout.tsx"],
    rules: { "astryx/globals-css-first": "error" },
  },
  {
    files: ["src/components/form/**"],
    rules: { "no-restricted-imports": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Sub-projects with their own tooling, and generated code.
    "layers/**",
    "templates/**",
    "src/generated/**",
  ]),
]);

export default eslintConfig;
