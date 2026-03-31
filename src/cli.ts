#!/usr/bin/env node

import { Command } from 'commander';
import { loadConfig } from './config/loader.js';
import { createProvider } from './providers/registry.js';
import { QueryEngine, type EngineEvent } from './engine/query-engine.js';
import { BashTool } from './tools/bash/index.js';
import { FileReadTool } from './tools/file-read/index.js';
import { FileEditTool } from './tools/file-edit/index.js';
import { FileWriteTool } from './tools/file-write/index.js';
import { GlobTool } from './tools/glob/index.js';
import { GrepTool } from './tools/grep/index.js';
import { findCommand } from './commands/registry.js';
import { handleEngineEvent, printBanner, printError, printInfo } from './ui/terminal.js';
import { askYesNo, readLine } from './ui/prompt.js';
import type { Tool } from './tools/types.js';

const program = new Command()
  .name('cheesecoder')
  .description('AI coding agent that works with any LLM provider')
  .version('0.1.0')
  .option('-p, --provider <provider>', 'LLM provider (anthropic, openai, gemini, ollama, custom)')
  .option('-m, --model <model>', 'Model name')
  .option('-k, --api-key <key>', 'API key')
  .option('--base-url <url>', 'Custom API base URL')
  .option('--trust', 'Skip all permission prompts')
  .option('--readonly', 'Only allow read-only tools')
  .option('--max-turns <n>', 'Maximum turns per query', parseInt)
  .argument('[prompt...]', 'Initial prompt to send')
  .action(async (promptParts: string[], options) => {
    try {
      const config = await loadConfig(options);

      // Validate provider
      const provider = createProvider({
        type: config.provider as 'anthropic' | 'openai' | 'gemini' | 'ollama' | 'custom',
        apiKey: config.apiKey,
        baseUrl: config.baseUrl,
        model: config.model,
      });

      const validation = await provider.validate();
      if (!validation.valid) {
        printError(validation.error ?? 'Provider validation failed.');
        printInfo(`Set your API key with: --api-key <key> or CHEESECODER_API_KEY env var`);
        process.exit(1);
      }

      // Register tools
      const tools: Tool[] = [BashTool, FileReadTool, FileEditTool, FileWriteTool, GlobTool, GrepTool];

      // Create engine
      const engine = new QueryEngine({
        provider,
        config,
        tools,
        askPermission: async (message: string) => {
          return askYesNo(message);
        },
      });

      if (promptParts.length > 0) {
        // Non-interactive mode: single prompt
        await runSinglePrompt(engine, promptParts.join(' '));
      } else {
        // Interactive REPL
        await runRepl(engine, config.provider, config.model);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      printError(message);
      process.exit(1);
    }
  });

async function runSinglePrompt(engine: QueryEngine, prompt: string): Promise<void> {
  for await (const event of engine.submitMessage(prompt)) {
    handleEngineEvent(event);
  }
}

async function runRepl(
  engine: QueryEngine,
  providerName: string,
  model: string,
): Promise<void> {
  printBanner(model, providerName);

  while (true) {
    let input: string;
    try {
      input = await readLine('\n> ');
    } catch {
      // EOF / Ctrl+C
      break;
    }

    const trimmed = input.trim();
    if (!trimmed) continue;
    if (trimmed === 'exit' || trimmed === 'quit') break;

    // Handle slash commands
    if (trimmed.startsWith('/')) {
      const cmd = findCommand(trimmed);
      if (cmd) {
        const args = trimmed.slice(trimmed.indexOf(' ') + 1) === trimmed ? '' : trimmed.slice(trimmed.indexOf(' ') + 1);
        try {
          if (cmd.type === 'local') {
            const result = await cmd.execute(args, {
              config: engine['config'],
              messages: engine.getMessages() as any,
              cwd: engine['config'].cwd,
            });
            if (result === '__COST__') {
              printInfo(engine.getCostSummary());
            } else {
              printInfo(result);
            }
          } else {
            // Prompt command — send to engine
            const promptContent = await cmd.getPromptContent(args, {
              config: engine['config'],
              messages: engine.getMessages() as any,
              cwd: engine['config'].cwd,
            });
            for await (const event of engine.submitMessage(promptContent)) {
              handleEngineEvent(event);
            }
          }
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          printError(msg);
        }
        continue;
      } else {
        printError(`Unknown command: ${trimmed.split(/\s/)[0]}`);
        printInfo('Type /help for available commands.');
        continue;
      }
    }

    // Regular message — send to engine
    try {
      for await (const event of engine.submitMessage(trimmed)) {
        handleEngineEvent(event);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      printError(msg);
    }
  }

  printInfo('\nGoodbye!');
}

program.parse();
