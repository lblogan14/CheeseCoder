import type { LocalCommand } from './types.js';
import { getMessageText } from '../messages/helpers.js';

export const copyCommand: LocalCommand = {
  type: 'local',
  name: 'copy',
  description: "Copy the last assistant response to clipboard.",

  async execute(args, context) {
    // Find the Nth-latest assistant message (default: last)
    const n = parseInt(args?.trim() || '1', 10);
    const assistantMsgs = context.messages.filter((m) => m.type === 'assistant');

    if (assistantMsgs.length === 0) {
      return 'No assistant messages to copy.';
    }

    const target = assistantMsgs[assistantMsgs.length - n];
    if (!target) {
      return `Only ${assistantMsgs.length} assistant messages available.`;
    }

    const text = getMessageText(target);

    // Try platform-specific clipboard
    try {
      const { execFile } = await import('child_process');
      const cmd = process.platform === 'darwin'
        ? { cmd: 'pbcopy', args: [] as string[] }
        : process.platform === 'win32'
          ? { cmd: 'clip', args: [] as string[] }
          : { cmd: 'xclip', args: ['-selection', 'clipboard'] };

      await new Promise<void>((resolve, reject) => {
        const child = execFile(cmd.cmd, cmd.args, (error) => {
          if (error) reject(error);
          else resolve();
        });
        child.stdin?.write(text);
        child.stdin?.end();
      });

      return `Copied ${text.length} characters to clipboard.`;
    } catch {
      return `Clipboard not available. Response text:\n\n${text.slice(0, 500)}${text.length > 500 ? '...' : ''}`;
    }
  },
};
