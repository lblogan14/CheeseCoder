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
import { EnterWorktreeTool, ExitWorktreeTool } from './tools/worktree/index.js';
import { SendMessageTool } from './tools/send-message/index.js';
import { SkillTool } from './tools/skill/index.js';
import { TeamCreateTool } from './tools/team-create/index.js';
import { TeamDeleteTool } from './tools/team-delete/index.js';
import { findCommand } from './commands/registry.js';
import { handleEngineEvent, printBanner, printError, printInfo, printSuccess } from './ui/terminal.js';
import { askYesNo, readLine } from './ui/prompt.js';
import { processUserInput } from './engine/input-processor.js';
import { loadSession } from './services/session-storage.js';
import { ensureMemoryDir } from './services/memory.js';
import { compactMessages } from './engine/compact.js';
import { setHooksConfig, type HooksConfig } from './services/hooks/index.js';
import { loadSkills } from './services/skills/index.js';
import { loadPlugins } from './services/plugins/index.js';
import { initFileHistory } from './services/file-history.js';
import { loadFeatureFlags } from './services/feature-flags.js';
import { loadMcpConfig } from './services/mcp/config.js';
import { connectMcpServer, getAllMcpTools } from './services/mcp/client.js';
import { createMcpToolWrapper } from './tools/mcp/index.js';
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

      // Initialize subsystems
      await loadFeatureFlags();
      await ensureMemoryDir();
      await loadSkills(config.cwd);
      await loadPlugins();

      // Load hooks from settings.json if present
      try {
        const { readFile } = await import('fs/promises');
        const { join } = await import('path');
        const { homedir } = await import('os');
        for (const path of [
          join(config.cwd, '.cheesecoder', 'settings.json'),
          join(homedir(), '.cheesecoder', 'settings.json'),
        ]) {
          try {
            const raw = await readFile(path, 'utf-8');
            const settings = JSON.parse(raw);
            if (settings.hooks) setHooksConfig(settings.hooks as HooksConfig);
          } catch { /* no file */ }
        }
      } catch { /* ignore */ }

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

      // Register built-in tools
      const tools: Tool[] = [
        BashTool, FileReadTool, FileEditTool, FileWriteTool, GlobTool, GrepTool,
        AgentTool, WebFetchTool, WebSearchTool, TodoWriteTool, NotebookEditTool, AskUserTool,
        EnterWorktreeTool, ExitWorktreeTool, SendMessageTool,
        SkillTool, TeamCreateTool, TeamDeleteTool,
      ];

      // Auto-connect MCP servers from .mcp.json (non-blocking)
      const mcpConfig = await loadMcpConfig(config.cwd);
      for (const [name, serverConfig] of Object.entries(mcpConfig.mcpServers)) {
        try {
          const conn = await connectMcpServer(name, serverConfig);
          printInfo(`MCP: connected to '${name}' (${conn.tools.length} tools)`);
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          printInfo(`MCP: failed to connect '${name}': ${msg}`);
        }
      }

      // Merge MCP tools with built-in tools
      const mcpToolDefs = getAllMcpTools();
      for (const def of mcpToolDefs) {
        tools.push(createMcpToolWrapper(def));
      }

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

      // Initialize file history tracking
      initFileHistory(engine.sessionId);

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
          if (result === '__EXIT__') {
            break; // Exits the while loop → triggers session save + goodbye
          } else if (result === '__COST__') {
            printInfo(engine.getCostSummary());
          } else if (result.startsWith('__COMPACT__')) {
            const customInstructions = result.includes(':') ? result.split(':').slice(1).join(':') : undefined;
            printInfo('Compacting conversation...');
            const compactResult = await compactMessages(
              engine.getMessages(),
              provider,
              engine.config.model,
              customInstructions,
            );
            if (compactResult.compacted) {
              printSuccess(
                `Compacted: ${compactResult.preTokenCount} → ${compactResult.postTokenCount} tokens`,
              );
            } else {
              printInfo('Nothing to compact (conversation too short).');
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
