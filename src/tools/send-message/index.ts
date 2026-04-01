import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

// ---------------------------------------------------------------------------
// Message mailbox (simple in-memory inter-agent messaging)
// ---------------------------------------------------------------------------

interface AgentMessage {
  from: string;
  to: string;
  content: string;
  timestamp: number;
}

const mailbox: AgentMessage[] = [];

export function getMessagesForAgent(agentId: string): AgentMessage[] {
  return mailbox.filter((m) => m.to === agentId);
}

export function clearMessagesForAgent(agentId: string): void {
  const indices: number[] = [];
  for (let i = mailbox.length - 1; i >= 0; i--) {
    if (mailbox[i]!.to === agentId) {
      indices.push(i);
    }
  }
  for (const idx of indices) {
    mailbox.splice(idx, 1);
  }
}

// ---------------------------------------------------------------------------
// SendMessageTool
// ---------------------------------------------------------------------------

const inputSchema = z.object({
  to: z
    .string()
    .describe('The recipient agent name or ID.'),
  content: z
    .string()
    .describe('The message content to send.'),
});

export const SendMessageTool = buildTool({
  name: 'SendMessage',
  description:
    'Send a message to another agent or teammate. Used for inter-agent coordination in multi-agent workflows.',
  inputSchema,

  async call(input): Promise<ToolResult> {
    const message: AgentMessage = {
      from: 'main',
      to: input.to,
      content: input.content,
      timestamp: Date.now(),
    };

    mailbox.push(message);

    return {
      data: {
        sent: true,
        to: input.to,
        messageCount: mailbox.filter((m) => m.to === input.to).length,
      },
    };
  },

  formatResult(output: ToolResult): ToolResultContent {
    const d = output.data as { to: string };
    return { type: 'text', text: `Message sent to ${d.to}` };
  },

  isReadOnly() {
    return true; // Doesn't modify filesystem
  },

  isConcurrencySafe() {
    return true;
  },

  formatForDisplay(input) {
    return `Send message to ${input.to}`;
  },
});
