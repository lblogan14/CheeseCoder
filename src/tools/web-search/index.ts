import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

const inputSchema = z.object({
  query: z.string().min(2).describe('The search query.'),
  allowed_domains: z
    .array(z.string())
    .optional()
    .describe('Only return results from these domains.'),
  blocked_domains: z
    .array(z.string())
    .optional()
    .describe('Exclude results from these domains.'),
});

export interface WebSearchOutput {
  results: Array<{ title: string; url: string; snippet: string }>;
  query: string;
}

/**
 * WebSearchTool performs web searches.
 *
 * Implementation uses a simple approach: fetch a search engine results page
 * and parse the results. For production use, integrate with a proper search API
 * (e.g., Brave Search, SerpAPI, or Anthropic's built-in web search).
 */
export const WebSearchTool = buildTool({
  name: 'WebSearch',
  description:
    'Search the web for information. Returns search results with titles, URLs, and snippets.',
  inputSchema,

  async call(input, context): Promise<ToolResult<WebSearchOutput>> {
    // Use DuckDuckGo lite as a simple no-API-key search
    const encodedQuery = encodeURIComponent(input.query);
    const url = `https://lite.duckduckgo.com/lite/?q=${encodedQuery}`;

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'CheeseCoder/0.1.0',
      },
      signal: context.abortSignal,
    });

    const html = await response.text();
    let results = parseDuckDuckGoLite(html);

    // Apply domain filters
    if (input.allowed_domains?.length) {
      const allowed = new Set(input.allowed_domains.map((d) => d.toLowerCase()));
      results = results.filter((r) => {
        try {
          const domain = new URL(r.url).hostname.toLowerCase();
          return allowed.has(domain) || [...allowed].some((d) => domain.endsWith('.' + d));
        } catch {
          return false;
        }
      });
    }
    if (input.blocked_domains?.length) {
      const blocked = new Set(input.blocked_domains.map((d) => d.toLowerCase()));
      results = results.filter((r) => {
        try {
          const domain = new URL(r.url).hostname.toLowerCase();
          return !blocked.has(domain) && ![...blocked].some((d) => domain.endsWith('.' + d));
        } catch {
          return true;
        }
      });
    }

    return {
      data: { results: results.slice(0, 10), query: input.query },
    };
  },

  formatResult(output: ToolResult<WebSearchOutput>): ToolResultContent {
    const { results, query } = output.data;
    if (results.length === 0) {
      return { type: 'text', text: `No results found for: ${query}` };
    }
    const lines = results.map(
      (r, i) => `${i + 1}. [${r.title}](${r.url})\n   ${r.snippet}`,
    );
    return { type: 'text', text: lines.join('\n\n') };
  },

  isReadOnly() {
    return true;
  },

  isConcurrencySafe() {
    return true;
  },

  formatForDisplay(input) {
    return `Search "${input.query}"`;
  },
});

/** Parse DuckDuckGo Lite HTML results. */
function parseDuckDuckGoLite(
  html: string,
): Array<{ title: string; url: string; snippet: string }> {
  const results: Array<{ title: string; url: string; snippet: string }> = [];

  // DDG lite uses a table-based layout with result links and snippets
  // Match links that are search results (not navigation)
  const linkPattern = /<a[^>]*rel="nofollow"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetPattern = /<td[^>]*class="result-snippet"[^>]*>([\s\S]*?)<\/td>/gi;

  const links: Array<{ url: string; title: string }> = [];
  let match;
  while ((match = linkPattern.exec(html)) !== null) {
    const url = match[1]!;
    const title = match[2]!.replace(/<[^>]+>/g, '').trim();
    if (url.startsWith('http') && title) {
      links.push({ url, title });
    }
  }

  const snippets: string[] = [];
  while ((match = snippetPattern.exec(html)) !== null) {
    snippets.push(match[1]!.replace(/<[^>]+>/g, '').trim());
  }

  for (let i = 0; i < links.length; i++) {
    results.push({
      title: links[i]!.title,
      url: links[i]!.url,
      snippet: snippets[i] ?? '',
    });
  }

  return results;
}
