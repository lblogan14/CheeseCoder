import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

const todoItemSchema = z.object({
  content: z.string().min(1).describe('The task description.'),
  status: z
    .enum(['pending', 'in_progress', 'completed'])
    .describe('Task status.'),
});

const inputSchema = z.object({
  todos: z.array(todoItemSchema).describe('The full updated todo list.'),
});

type TodoItem = z.infer<typeof todoItemSchema>;

export interface TodoOutput {
  oldTodos: TodoItem[];
  newTodos: TodoItem[];
}

// In-memory store keyed by session (simple global for now)
const todoStore = new Map<string, TodoItem[]>();
const SESSION_KEY = '__default__';

export const TodoWriteTool = buildTool({
  name: 'TodoWrite',
  description:
    'Create and manage a task list for tracking progress. Update the full list each time — mark tasks as in_progress when starting and completed when done.',
  inputSchema,

  async call(input): Promise<ToolResult<TodoOutput>> {
    const oldTodos = todoStore.get(SESSION_KEY) ?? [];
    const newTodos = input.todos;

    todoStore.set(SESSION_KEY, newTodos);

    return {
      data: { oldTodos, newTodos },
    };
  },

  formatResult(output: ToolResult<TodoOutput>): ToolResultContent {
    const { newTodos } = output.data;
    if (newTodos.length === 0) {
      return { type: 'text', text: 'Todo list cleared.' };
    }

    const statusIcon = (s: string) => {
      switch (s) {
        case 'completed': return '[x]';
        case 'in_progress': return '[>]';
        default: return '[ ]';
      }
    };

    const lines = newTodos.map(
      (t, i) => `${i + 1}. ${statusIcon(t.status)} ${t.content}`,
    );
    return { type: 'text', text: lines.join('\n') };
  },

  isReadOnly() {
    return true; // Doesn't modify the filesystem
  },

  isConcurrencySafe() {
    return false;
  },

  formatForDisplay() {
    return 'Update todo list';
  },
});

/** Get the current todo list (for display by the CLI). */
export function getCurrentTodos(): TodoItem[] {
  return todoStore.get(SESSION_KEY) ?? [];
}
