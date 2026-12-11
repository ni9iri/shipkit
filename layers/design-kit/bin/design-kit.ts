#!/usr/bin/env node
import type { Command } from '../src/cli.ts';
import { applyCommand } from '../src/commands/apply.ts';
import { catalogCheckCommand } from '../src/commands/catalog-check.ts';
import { decideCommand } from '../src/commands/decide.ts';
import { CheckError, UsageError } from '../src/errors.ts';

const COMMANDS: readonly Command[] = [decideCommand, catalogCheckCommand, applyCommand];

const USAGE = `Usage: design-kit <command> [options]

Commands:
${COMMANDS.map((command) => `  ${command.name.padEnd(16)} ${command.summary}`).join('\n')}

Run "design-kit <command> --help" for a command's options.`;

const wantsHelp = (args: string[]) => args.includes('--help') || args.includes('-h');

async function main(args: string[]): Promise<number> {
  const command = COMMANDS.find((candidate) =>
    candidate.name.split(' ').every((word, index) => args[index] === word),
  );
  if (command === undefined) {
    if (wantsHelp(args)) {
      console.log(USAGE);
      return 0;
    }
    console.error(args.length === 0 ? 'Missing command.' : `Unknown command "${args[0]}".`);
    console.error(USAGE);
    return 2;
  }

  const rest = args.slice(command.name.split(' ').length);
  if (wantsHelp(rest)) {
    console.log(command.help);
    return 0;
  }
  try {
    await command.run(rest);
    return 0;
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(`design-kit ${command.name}: ${error.message}`);
      console.error(`Run "design-kit ${command.name} --help" for usage.`);
      return 2;
    }
    if (error instanceof CheckError) {
      console.error(error.message);
      return 1;
    }
    throw error;
  }
}

process.exitCode = await main(process.argv.slice(2));
