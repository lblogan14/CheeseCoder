import type { LocalCommand } from './types.js';
import { listMemories, loadMemoryIndex, deleteMemory } from '../services/memory.js';

export const memoryCommand: LocalCommand = {
  type: 'local',
  name: 'memory',
  description: 'View or manage persistent memories.',

  async execute(args) {
    const parts = args?.trim().split(/\s+/) ?? [];
    const action = parts[0] ?? '';

    switch (action) {
      case 'list':
      case '': {
        const memories = await listMemories();
        if (memories.length === 0) {
          return 'No memories saved yet. Memories are saved automatically during conversations, or you can ask CheeseCoder to remember something.';
        }
        const lines = memories.map(
          (m) => `  ${m.filename.padEnd(30)} [${m.type}] ${m.name} — ${m.description}`,
        );
        return ['Saved memories:', '', ...lines].join('\n');
      }

      case 'index': {
        const index = await loadMemoryIndex();
        return index;
      }

      case 'delete':
      case 'remove': {
        const filename = parts[1];
        if (!filename) {
          return 'Usage: /memory delete <filename>';
        }
        const deleted = await deleteMemory(filename);
        return deleted
          ? `Deleted memory: ${filename}`
          : `Memory not found: ${filename}`;
      }

      default:
        return [
          'Usage:',
          '  /memory              List all memories',
          '  /memory list         List all memories',
          '  /memory index        Show MEMORY.md index',
          '  /memory delete <file> Delete a memory file',
        ].join('\n');
    }
  },
};
