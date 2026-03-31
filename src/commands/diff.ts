import { execFile } from 'child_process';
import type { LocalCommand } from './types.js';

export const diffCommand: LocalCommand = {
  type: 'local',
  name: 'diff',
  description: 'Show uncommitted changes.',

  async execute(args, context) {
    const diffArgs = args?.trim() ? args.trim().split(/\s+/) : [];
    const baseArgs = ['diff', '--stat', ...diffArgs];

    const stat = await gitExec(baseArgs, context.cwd);
    if (!stat.trim()) {
      return 'No uncommitted changes.';
    }

    const full = await gitExec(['diff', ...diffArgs], context.cwd);

    // Truncate if very long
    const MAX = 20_000;
    const truncated = full.length > MAX;
    const output = truncated ? full.slice(0, MAX) + '\n... (truncated)' : full;

    return `${stat}\n${output}`;
  },
};

function gitExec(args: string[], cwd: string): Promise<string> {
  return new Promise((resolve) => {
    execFile('git', args, { cwd, timeout: 15_000, maxBuffer: 5 * 1024 * 1024 }, (error, stdout) => {
      resolve(stdout?.toString() ?? '');
    });
  });
}
