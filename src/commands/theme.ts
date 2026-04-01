import type { LocalCommand } from './types.js';

const THEMES = ['default', 'dark', 'light', 'minimal'] as const;

export const themeCommand: LocalCommand = {
  type: 'local',
  name: 'theme',
  description: 'Change the terminal output theme.',

  async execute(args, context) {
    const theme = args?.trim().toLowerCase();

    if (!theme) {
      const current = (context.config as unknown as Record<string, unknown>)['theme'] ?? 'default';
      return `Current theme: ${current}\nAvailable: ${THEMES.join(', ')}`;
    }

    if (!THEMES.includes(theme as typeof THEMES[number])) {
      return `Unknown theme '${theme}'. Available: ${THEMES.join(', ')}`;
    }

    (context.config as unknown as Record<string, unknown>)['theme'] = theme;
    return `Theme set to: ${theme}`;
  },
};
