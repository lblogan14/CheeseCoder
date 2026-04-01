import type { Command } from './types.js';
import { helpCommand } from './help.js';
import { clearCommand } from './clear.js';
import { modelCommand } from './model.js';
import { costCommand } from './cost.js';
import { sessionsCommand } from './sessions.js';
import { compactCommand } from './compact.js';
import { contextCommand } from './context.js';
import { commitCommand } from './commit.js';
import { prCommand } from './pr.js';
import { reviewCommand } from './review.js';
import { diffCommand } from './diff.js';
import { initCommand } from './init.js';
import { configCommand } from './config.js';
import { memoryCommand } from './memory.js';
import { mcpCommand } from './mcp.js';
import { statusCommand } from './status.js';
import { doctorCommand } from './doctor.js';
import { planCommand } from './plan.js';
import { permissionsCommand } from './permissions.js';
import { tasksCommand } from './tasks.js';
import { exitCommand } from './exit.js';
import { exportCommand } from './export.js';
import { copyCommand } from './copy.js';
import { effortCommand } from './effort.js';
import { themeCommand } from './theme.js';
import { branchCommand } from './branch.js';

const ALL_COMMANDS: Command[] = [
  helpCommand,
  clearCommand,
  modelCommand,
  costCommand,
  sessionsCommand,
  compactCommand,
  contextCommand,
  commitCommand,
  prCommand,
  reviewCommand,
  diffCommand,
  initCommand,
  configCommand,
  memoryCommand,
  mcpCommand,
  statusCommand,
  doctorCommand,
  planCommand,
  permissionsCommand,
  tasksCommand,
  exitCommand,
  exportCommand,
  copyCommand,
  effortCommand,
  themeCommand,
  branchCommand,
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
