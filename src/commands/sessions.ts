import type { LocalCommand } from './types.js';
import { listSessions } from '../services/session-storage.js';

export const sessionsCommand: LocalCommand = {
  type: 'local',
  name: 'sessions',
  description: 'List recent saved sessions.',
  aliases: ['resume'],

  async execute() {
    const sessions = await listSessions();
    if (sessions.length === 0) {
      return 'No saved sessions. Sessions are auto-saved when you exit the REPL.';
    }
    const lines = sessions.map(
      (s) => `  ${s.id}  ${s.updatedAt.slice(0, 16).replace('T', ' ')}  ${s.summary ?? '(no summary)'}`,
    );
    return [
      'Recent sessions:',
      '',
      ...lines,
      '',
      'Resume with: cheesecoder --resume <id>',
    ].join('\n');
  },
};
