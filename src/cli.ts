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
import { AgentTool } from './tools/agent/index.js';
import { WebFetchTool } from './tools/web-fetch/index.js';
import { WebSearchTool } from './tools/web-search/index.js';
import { TodoWriteTool } from './tools/todo/index.js';
import { NotebookEditTool } from './tools/notebook-edit/index.js';
import { AskUserTool } from './tools/ask-user/index.js';
import { findCommand } from './commands/registry.js';
import { handleEngineEvent, printBanner, printError, printInfo, printSuccess } from './ui/terminal.js';
import { askYesNo, readLine } from './ui/prompt.js';
import { processUserInput } from './engine/input-processor.js';
import { loadSession, listSessions } from './services/session-storage.js';
import { ensureMemoryDir } from './services/memory.js';
import { compactMessages } from './engine/compact.js';
import { getContextUsagePercent } from './engine/compact.js';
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
  .option('--resume <id>', 'Resume a previous session by ID')
  .argument('[prompt...]', 'Initial prompt to send')
  .action(async (promptParts: string[], options) => {
    try {
      const config = await loadConfig(options);

      // Ensure memory directory
      await ensureMemoryDir();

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
        printInfo('Set your API key with: --api-key <key> or CHEESECODER_API_KEY env var');
        process.exit(1);
      }

      // Register tools
      const tools: Tool[] = [
        BashTool, FileReadTool, FileEditTool, FileWriteTool, GlobTool, GrepTool,
        AgentTool, WebFetchTool, WebSearchTool, TodoWriteTool, NotebookEditTool, AskUserTool,
      ];

      // Create engine (optionally resuming a session)
      const engine = new QueryEngine({
        provider,
        config,
        tools,
        askPermission: async (message: string) => {
          return askYesNo(message);
        },
        sessionId: options.resume,
      });

      // Resume session if requested
      if (options.resume) {
        const session = await loadSession(options.resume);
        if (session) {
          engine.setMessages(session.messages);
          printSuccess(`Resumed session ${options.resume} (${session.meta.messageCount} messages)`);
        } else {
          printError(`Session ${options.resume} not found.`);
          process.exit(1);
        }
      }

      if (promptParts.length > 0) {
        await runSinglePrompt(engine, promptParts.join(' '));
      } else {
        await runRepl(engine, provider, config.provider, config.model);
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
  provider: import('./providers/types.js').LLMProvider,
  providerName: string,
  model: string,
): Promise<void> {
  printBanner(model, providerName);
  printInfo(`Session: ${engine.sessionId}`);

  while (true) {
    let input: string;
    try {
      input = await readLine('\n> ');
    } catch {
      break;
    }

    const trimmed = input.trim();
    if (!trimmed) continue;
    if (trimmed === 'exit' || trimmed === 'quit') break;

    // Process input (handles slash commands, @file references)
    const processed = await processUserInput(trimmed, engine.config.cwd);

    if (processed.type === 'command' && processed.command) {
      const cmd = processed.command;
      const args = processed.commandArgs ?? '';
      try {
        if (cmd.type === 'local') {
          const result = await cmd.execute(args, {
            config: engine.config,
            messages: engine.getMessages(),
            cwd: engine.config.cwd,
          });
          if (result === '__COST__') {
            printInfo(engine.getCostSummary());
          } else if (result === '__COMPACT__') {
            printInfo('Compacting conversation...');
            const compactResult = await compactMessages(
              engine.getMessages(),
              provider,
              engine.config.model,
            );
            if (compactResult.compacted) {
              printSuccess(
                `Compacted: ${compactResult.preTokenCount} → ${compactResult.postTokenCount} tokens`,
              );
            } else {
              printInfo('Nothing to compact (conversation too short).');
            }
          } else if (result === '__CONTEXT__') {
            const pct = getContextUsagePercent(engine.getMessages(), engine.config.model);
            printInfo(`Context usage: ~${pct}%`);
          } else if (result === '__SESSIONS__') {
            const sessions = await listSessions();
            if (sessions.length === 0) {
              printInfo('No saved sessions.');
            } else {
              const lines = sessions.map(
                (s) => `  ${s.id}  ${s.updatedAt.slice(0, 16)}  ${s.summary ?? '(no summary)'}`,
              );
              printInfo(['Recent sessions:', '', ...lines].join('\n'));
            }
          } else {
            printInfo(result);
          }
        } else {
          const promptContent = await cmd.getPromptContent(args, {
            config: engine.config,
            messages: engine.getMessages(),
            cwd: engine.config.cwd,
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
    }

    // Regular message (possibly with file attachments)
    try {
      const content = processed.content ?? [{ type: 'text' as const, text: trimmed }];
      for await (const event of engine.submitMessage(content)) {
        handleEngineEvent(event);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      printError(msg);
    }
  }

  // Save session on exit
  await engine.persistSession().catch(() => {});
  printInfo(`Session saved: ${engine.sessionId}`);
  printInfo('Goodbye!');
}

program.parse();
