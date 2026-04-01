import type { LocalCommand } from './types.js';

export const branchCommand: LocalCommand = {
  type: 'local',
  name: 'branch',
  description: 'Create a conversation branch (save a checkpoint you can return to).',
  aliases: ['fork'],

  async execute(args, context) {
    // Save current messages as a named branch in session storage
    const { saveSession } = await import('../services/session-storage.js');
    const branchName = args?.trim() || `branch-${Date.now()}`;
    const branchId = `branch-${branchName}`;

    await saveSession(branchId, [...context.messages], {
      startedAt: new Date().toISOString(),
      cwd: context.cwd,
      model: context.config.model,
      provider: context.config.provider,
    });

    return `Branch '${branchName}' saved (${context.messages.length} messages). Resume with: cheesecoder --resume ${branchId}`;
  },
};
