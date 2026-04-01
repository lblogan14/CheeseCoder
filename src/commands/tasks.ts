import type { LocalCommand } from './types.js';
import { getCurrentTodos } from '../tools/todo/index.js';

export const tasksCommand: LocalCommand = {
  type: 'local',
  name: 'tasks',
  description: 'Show the current task/todo list.',
  aliases: ['todos'],

  async execute() {
    const todos = getCurrentTodos();
    if (todos.length === 0) {
      return 'No tasks. The LLM can create tasks using the TodoWrite tool.';
    }

    const statusIcon = (s: string) => {
      switch (s) {
        case 'completed': return '[x]';
        case 'in_progress': return '[>]';
        default: return '[ ]';
      }
    };

    const lines = [
      'Tasks:',
      '',
      ...todos.map((t, i) => `  ${i + 1}. ${statusIcon(t.status)} ${t.content}`),
    ];

    return lines.join('\n');
  },
};
