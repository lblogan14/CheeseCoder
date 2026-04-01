import { execFile } from 'child_process';
import type { LocalCommand } from './types.js';

export const doctorCommand: LocalCommand = {
  type: 'local',
  name: 'doctor',
  description: 'Diagnose environment and verify installation.',

  async execute(_args, context) {
    const checks: Array<{ name: string; status: 'ok' | 'warn' | 'fail'; detail: string }> = [];

    // Node version
    checks.push({
      name: 'Node.js',
      status: parseInt(process.version.slice(1)) >= 18 ? 'ok' : 'fail',
      detail: process.version,
    });

    // Git
    const gitVersion = await tryExec('git', ['--version']);
    checks.push({
      name: 'Git',
      status: gitVersion ? 'ok' : 'fail',
      detail: gitVersion ?? 'not found',
    });

    // Ripgrep
    const rgVersion = await tryExec('rg', ['--version']);
    checks.push({
      name: 'Ripgrep (rg)',
      status: rgVersion ? 'ok' : 'warn',
      detail: rgVersion ?? 'not found (grep will be used as fallback)',
    });

    // GitHub CLI
    const ghVersion = await tryExec('gh', ['--version']);
    checks.push({
      name: 'GitHub CLI (gh)',
      status: ghVersion ? 'ok' : 'warn',
      detail: ghVersion ?? 'not found (/pr and /review require it)',
    });

    // API keys
    const hasAnthropic = !!process.env['ANTHROPIC_API_KEY'] || !!context.config.apiKey;
    const hasOpenAI = !!process.env['OPENAI_API_KEY'];
    const hasGoogle = !!process.env['GOOGLE_API_KEY'];
    checks.push({
      name: 'API Keys',
      status: hasAnthropic || hasOpenAI || hasGoogle ? 'ok' : 'fail',
      detail: [
        hasAnthropic ? 'Anthropic ✓' : 'Anthropic ✗',
        hasOpenAI ? 'OpenAI ✓' : 'OpenAI ✗',
        hasGoogle ? 'Google ✓' : 'Google ✗',
      ].join(', '),
    });

    // Format output
    const icon = (s: string) => s === 'ok' ? '✓' : s === 'warn' ? '⚠' : '✗';
    const lines = [
      'Environment Diagnostics',
      '─'.repeat(40),
      ...checks.map((c) => `  ${icon(c.status)} ${c.name.padEnd(18)} ${c.detail}`),
    ];

    return lines.join('\n');
  },
};

function tryExec(cmd: string, args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 5_000 }, (error, stdout) => {
      if (error) resolve(null);
      else resolve(stdout.trim().split('\n')[0] ?? null);
    });
  });
}
