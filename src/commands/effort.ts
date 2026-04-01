import type { LocalCommand } from './types.js';

export const effortCommand: LocalCommand = {
  type: 'local',
  name: 'effort',
  description: 'Set reasoning effort level (low, medium, high, max).',

  async execute(args, context) {
    const level = args?.trim().toLowerCase();
    const valid = ['low', 'medium', 'high', 'max'];

    if (!level) {
      return `Current effort: ${(context.config as unknown as Record<string, unknown>)['effort'] ?? 'high (default)'}\nUsage: /effort <${valid.join('|')}>`;
    }

    if (!valid.includes(level)) {
      return `Invalid effort level. Choose from: ${valid.join(', ')}`;
    }

    (context.config as unknown as Record<string, unknown>)['effort'] = level;

    // Map effort to temperature hint (the actual effect is provider-dependent)
    const tempMap: Record<string, number> = { low: 0, medium: 0.3, high: 0.7, max: 1.0 };
    return `Effort set to: ${level} (temperature hint: ${tempMap[level]})`;
  },
};
