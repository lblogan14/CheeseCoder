import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';
import { readLine } from '../../ui/prompt.js';

const optionSchema = z.object({
  label: z.string().describe('Display text for this option.'),
  description: z.string().optional().describe('Explanation of what this option means.'),
});

const questionSchema = z.object({
  question: z.string().describe('The question to ask the user.'),
  options: z
    .array(optionSchema)
    .min(2)
    .max(4)
    .optional()
    .describe('2-4 answer choices. If omitted, the user types a free-form answer.'),
});

const inputSchema = z.object({
  questions: z
    .array(questionSchema)
    .min(1)
    .max(4)
    .describe('1-4 questions to ask the user.'),
});

type Question = z.infer<typeof questionSchema>;

export interface AskUserOutput {
  answers: Record<string, string>;
}

export const AskUserTool = buildTool({
  name: 'AskUser',
  description:
    'Ask the user a question or present choices. Use when you need clarification, confirmation, or the user to make a decision.',
  inputSchema,

  async call(input): Promise<ToolResult<AskUserOutput>> {
    const answers: Record<string, string> = {};

    for (const q of input.questions) {
      const answer = await askQuestion(q);
      answers[q.question] = answer;
    }

    return { data: { answers } };
  },

  formatResult(output: ToolResult<AskUserOutput>): ToolResultContent {
    const entries = Object.entries(output.data.answers);
    const lines = entries.map(([q, a]) => `Q: ${q}\nA: ${a}`);
    return { type: 'text', text: lines.join('\n\n') };
  },

  isReadOnly() {
    return true;
  },

  isConcurrencySafe() {
    return false; // Requires user interaction
  },

  formatForDisplay(input) {
    return `Ask: ${input.questions[0]?.question.slice(0, 50) ?? '...'}`;
  },
});

async function askQuestion(q: Question): Promise<string> {
  if (q.options && q.options.length > 0) {
    // Multiple choice
    const lines = [`\n${q.question}`];
    q.options.forEach((opt, i) => {
      const desc = opt.description ? ` — ${opt.description}` : '';
      lines.push(`  ${i + 1}) ${opt.label}${desc}`);
    });
    const prompt = lines.join('\n') + '\nChoice (number): ';
    const answer = await readLine(prompt);
    const idx = parseInt(answer.trim(), 10) - 1;
    if (idx >= 0 && idx < q.options.length) {
      return q.options[idx]!.label;
    }
    return answer.trim(); // Fall back to raw input
  } else {
    // Free-form
    return readLine(`\n${q.question}\n> `);
  }
}
