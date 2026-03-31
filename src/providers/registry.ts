import type { LLMProvider, ProviderConfig } from './types.js';
import { AnthropicProvider } from './anthropic.js';
import { OpenAIProvider } from './openai.js';
import { GeminiProvider } from './gemini.js';

/**
 * Create an LLM provider from configuration.
 */
export function createProvider(config: ProviderConfig): LLMProvider {
  switch (config.type) {
    case 'anthropic':
      return new AnthropicProvider(config.apiKey, config.baseUrl);
    case 'openai':
      return new OpenAIProvider(config.apiKey, config.baseUrl);
    case 'gemini':
      return new GeminiProvider(config.apiKey);
    case 'ollama':
      // Ollama uses OpenAI-compatible API
      return new OpenAIProvider(
        config.apiKey ?? 'ollama',
        config.baseUrl ?? 'http://localhost:11434/v1',
      );
    case 'custom':
      // Custom providers use OpenAI-compatible API with custom base URL
      if (!config.baseUrl) {
        throw new Error('Custom provider requires a baseUrl');
      }
      return new OpenAIProvider(config.apiKey, config.baseUrl);
    default:
      throw new Error(`Unknown provider type: ${config.type}`);
  }
}

/** Get information about available providers. */
export function getAvailableProviders(): Array<{ type: string; description: string }> {
  return [
    { type: 'anthropic', description: 'Anthropic Claude models (claude-sonnet-4, claude-opus-4, etc.)' },
    { type: 'openai', description: 'OpenAI models (gpt-4o, o1, o3, etc.)' },
    { type: 'gemini', description: 'Google Gemini models (gemini-2.5-flash, gemini-2.5-pro, etc.)' },
    { type: 'ollama', description: 'Local models via Ollama (llama3, codellama, etc.)' },
    { type: 'custom', description: 'Any OpenAI-compatible API endpoint' },
  ];
}
