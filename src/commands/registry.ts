import type { Command } from './types.js';
import { helpCommand } from './help.js';
import { clearCommand } from './clear.js';
import { modelCommand } from './model.js';
import { costCommand } from './cost.js';
import { sessionsCommand } from './sessions.js';
import { compactCommand } from './compact.js';
import { contextCommand } from './context.js';

const ALL_COMMANDS: Command[] = [
  helpCommand,
  clearCommand,
  modelCommand,
  costCommand,
  sessionsCommand,
  compactCommand,
  contextCommand,
];

export function getCommands(): Command[] {
  return ALL_COMMANDS.filter((c) => c.isEnabled?.() ?? true);
}

export function findCommand(input: string): Command | undefined {
  const name = input.startsWith('/') ? input.slice(1).split(/\s/)[0] : input.split(/\s/)[0];
  if (!name) return undefined;
  return ALL_COMMANDS.find(
    (c) => c.name === name || c.aliases?.includes(name ?? ''),
  );
}
