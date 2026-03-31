import type { LLMProvider, LLMRequestParams } from '../providers/types.js';
import type { Message } from '../messages/types.js';
import { createSystemMessage, createUserMessage, createAssistantMessage, getMessageText } from '../messages/helpers.js';
import {
  estimateConversationTokens,
  estimateTokens,
  getContextWindowSize,
} from '../utils/tokens.js';
import { getDefaultMaxTokens } from '../config/model-config.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const AUTOCOMPACT_BUFFER_TOKENS = 13_000;
const MAX_SUMMARY_OUTPUT_TOKENS = 8_192;

// ---------------------------------------------------------------------------
// Compaction prompt
// ---------------------------------------------------------------------------

const COMPACT_PROMPT = `You are a conversation summarizer. Summarize the conversation so far, preserving ALL important technical details.

Your summary MUST include:
1. The user's primary request and goals
2. Key technical decisions made
3. All file paths mentioned or modified
4. Code changes made (file, what changed, why)
5. Errors encountered and how they were resolved
6. Current state of work (what's done, what's pending)
7. Any specific instructions or constraints the user gave

Be thorough and specific — include function names, file paths, error messages, and code patterns.
Do NOT use tools. Respond with plain text only.

Write your summary now:`;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CompactResult {
  compacted: boolean;
  preTokenCount: number;
  postTokenCount: number;
  summaryText?: string;
}

export interface AutoCompactState {
  consecutiveFailures: number;
}

// ---------------------------------------------------------------------------
// Core compaction
// ---------------------------------------------------------------------------

/**
 * Compact a conversation by summarizing older messages.
 * Keeps the most recent messages intact and summarizes everything before them.
 */
export async function compactMessages(
  messages: Message[],
  provider: LLMProvider,
  model: string,
  customInstructions?: string,
): Promise<CompactResult> {
  const preTokenCount = estimateConversationTokens(messages);

  if (messages.length < 4) {
    return { compacted: false, preTokenCount, postTokenCount: preTokenCount };
  }

  // Keep the last few messages intact (last user message + last assistant response + tool results)
  const keepCount = Math.min(4, Math.floor(messages.length / 2));
  const toSummarize = messages.slice(0, messages.length - keepCount);
  const toKeep = messages.slice(messages.length - keepCount);

  // Build the conversation text to summarize
  const conversationText = toSummarize
    .map((msg) => {
      if (msg.type === 'system') return `[System]: ${msg.content}`;
      const text = getMessageText(msg);
      return msg.type === 'user' ? `[User]: ${text}` : `[Assistant]: ${text}`;
    })
    .join('\n\n');

  const prompt = customInstructions
    ? `${COMPACT_PROMPT}\n\nAdditional instructions: ${customInstructions}`
    : COMPACT_PROMPT;

  // Ask the model to summarize
  try {
    const summaryText = await getSummary(provider, model, conversationText, prompt);

    // Build compacted messages
    const boundaryMarker = createSystemMessage(
      '[Conversation compacted — older messages summarized below]',
      'compact_boundary',
    );

    const summaryMessage = createUserMessage(
      `Here is a summary of our conversation so far:\n\n${summaryText}`,
    );

    const compactedMessages = [boundaryMarker, summaryMessage, ...toKeep];

    // Replace messages in-place
    messages.length = 0;
    messages.push(...compactedMessages);

    const postTokenCount = estimateConversationTokens(messages);

    return {
      compacted: true,
      preTokenCount,
      postTokenCount,
      summaryText,
    };
  } catch (error) {
    // Compaction failed — leave messages unchanged
    return { compacted: false, preTokenCount, postTokenCount: preTokenCount };
  }
}

/**
 * Check if auto-compaction should trigger.
 */
export function shouldAutoCompact(
  messages: Message[],
  model: string,
  state: AutoCompactState,
): boolean {
  if (state.consecutiveFailures >= 3) return false;

  const contextWindow = getContextWindowSize(model);
  const maxOutputTokens = Math.min(getDefaultMaxTokens(model), 20_000);
  const effectiveWindow = contextWindow - maxOutputTokens;
  const threshold = effectiveWindow - AUTOCOMPACT_BUFFER_TOKENS;

  const currentTokens = estimateConversationTokens(messages);
  return currentTokens >= threshold;
}

/**
 * Get context usage as a percentage.
 */
export function getContextUsagePercent(messages: Message[], model: string): number {
  const contextWindow = getContextWindowSize(model);
  const currentTokens = estimateConversationTokens(messages);
  return Math.round((currentTokens / contextWindow) * 100);
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

async function getSummary(
  provider: LLMProvider,
  model: string,
  conversationText: string,
  prompt: string,
): Promise<string> {
  const params: LLMRequestParams = {
    model,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: `${conversationText}\n\n---\n\n${prompt}` },
        ],
      },
    ],
    max_tokens: MAX_SUMMARY_OUTPUT_TOKENS,
    temperature: 0,
  };

  let summaryText = '';
  for await (const event of provider.stream(params)) {
    if (
      event.type === 'content_block_delta' &&
      event.delta.type === 'text_delta'
    ) {
      summaryText += event.delta.text;
    }
  }

  if (!summaryText.trim()) {
    throw new Error('Empty summary returned');
  }

  return summaryText.trim();
}
