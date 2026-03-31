import type { LocalCommand } from './types.js';
import { getAvailableProviders } from '../providers/registry.js';

export const modelCommand: LocalCommand = {
  type: 'local',
  name: 'model',
  description: 'Show or switch the current model/provider.',

  async execute(args, context) {
    if (!args.trim()) {
      const providers = getAvailableProviders();
      const lines = [
        `Current provider: ${context.config.provider}`,
        `Current model: ${context.config.model}`,
        '',
        'Available providers:',
        ...providers.map((p) => `  ${p.type.padEnd(12)} ${p.description}`),
        '',
        'Usage:',
        '  /model <model-name>               Switch model',
        '  /model --provider <provider>       Switch provider',
        '  /model --key <api-key>             Set API key',
      ];
      return lines.join('\n');
    }

    // Parse arguments
    const parts = args.trim().split(/\s+/);
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]!;
      if (part === '--provider' && parts[i + 1]) {
        context.config.provider = parts[i + 1]!;
        i++;
      } else if (part === '--key' && parts[i + 1]) {
        context.config.apiKey = parts[i + 1]!;
        i++;
      } else if (!part.startsWith('--')) {
        context.config.model = part;
      }
    }

    return `Switched to ${context.config.provider}/${context.config.model}`;
  },
};
