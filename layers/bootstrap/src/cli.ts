import { type ParseArgsOptionsConfig, parseArgs } from 'node:util';
import { UsageError } from './errors.ts';

export type Command = {
  name: string;
  summary: string;
  help: string;
  run: (args: string[]) => Promise<void>;
};

export function parseOptions<T extends ParseArgsOptionsConfig>(args: string[], options: T) {
  let parsed: ReturnType<typeof parseArgs<{ args: string[]; options: T; strict: true; tokens: true }>>;
  try {
    parsed = parseArgs({ args, options, strict: true, tokens: true });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
  const seen = new Set<string>();
  for (const token of parsed.tokens) {
    if (token.kind !== 'option' || options[token.name]?.type !== 'string') continue;
    if (seen.has(token.name)) throw new UsageError(`--${token.name} was given more than once.`);
    seen.add(token.name);
  }
  return parsed.values;
}

export function oneOf<T extends string>(option: string, value: string | undefined, allowed: readonly T[]): T {
  const match = allowed.find((candidate) => candidate === value);
  if (match !== undefined) return match;
  const problem = value === undefined ? `Missing --${option}` : `Unknown --${option} "${value}"`;
  throw new UsageError(`${problem}. Allowed values: ${allowed.join(', ')}.`);
}

export function required(option: string, value: string | undefined, what: string): string {
  if (value === undefined || value.trim() === '') throw new UsageError(`Missing --${option}: ${what}.`);
  return value;
}
