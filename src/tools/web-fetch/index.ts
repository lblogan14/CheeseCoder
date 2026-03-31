import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

const inputSchema = z.object({
  url: z.string().describe('The URL to fetch content from.'),
  prompt: z
    .string()
    .optional()
    .describe('Optional prompt to apply to the fetched content (e.g., "extract the API documentation").'),
});

export interface WebFetchOutput {
  url: string;
  content: string;
  statusCode: number;
  truncated: boolean;
}

const MAX_CONTENT_CHARS = 100_000;

export const WebFetchTool = buildTool({
  name: 'WebFetch',
  description:
    'Fetch content from a URL. Returns the page content as text. For HTML pages, the content is converted to a readable text format.',
  inputSchema,

  async call(input, context): Promise<ToolResult<WebFetchOutput>> {
    const startTime = Date.now();

    const response = await fetch(input.url, {
      headers: {
        'User-Agent': 'CheeseCoder/0.1.0',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.7',
      },
      signal: context.abortSignal,
    });

    let content = await response.text();
    const statusCode = response.status;

    // Simple HTML to text conversion
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('html')) {
      content = htmlToText(content);
    }

    const truncated = content.length > MAX_CONTENT_CHARS;
    if (truncated) {
      content = content.slice(0, MAX_CONTENT_CHARS);
    }

    // If a prompt was provided, prepend it as context
    if (input.prompt) {
      content = `[User requested: ${input.prompt}]\n\n${content}`;
    }

    return {
      data: { url: input.url, content, statusCode, truncated },
    };
  },

  formatResult(output: ToolResult<WebFetchOutput>): ToolResultContent {
    const { content, statusCode, truncated } = output.data;
    if (statusCode >= 400) {
      return { type: 'error', text: `HTTP ${statusCode}: ${content.slice(0, 500)}` };
    }
    const suffix = truncated ? '\n(content truncated)' : '';
    return { type: 'text', text: content + suffix };
  },

  isReadOnly() {
    return true;
  },

  isConcurrencySafe() {
    return true;
  },

  formatForDisplay(input) {
    return `Fetch ${input.url}`;
  },
});

/** Basic HTML to readable text conversion. */
function htmlToText(html: string): string {
  return html
    // Remove script and style blocks
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    // Convert common block elements to newlines
    .replace(/<\/(p|div|h[1-6]|li|tr|br\s*\/?)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(ul|ol|table|thead|tbody)>/gi, '\n')
    // Convert headers
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level, text) => {
      return '\n' + '#'.repeat(Number(level)) + ' ' + text.trim() + '\n';
    })
    // Convert links
    .replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    // Remove all remaining tags
    .replace(/<[^>]+>/g, '')
    // Decode common HTML entities
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    // Collapse whitespace
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
