# CheeseCoder

A model-agnostic AI coding agent for the terminal. Switch between Anthropic, OpenAI, Google Gemini, Ollama, or any OpenAI-compatible endpoint with a single flag.

```bash
cheesecoder "add error handling to src/api.ts"
cheesecoder --provider openai --model gpt-4o "refactor this function"
cheesecoder --provider gemini --model gemini-2.5-flash "explain this codebase"
cheesecoder --provider ollama --model llama3 "review this code"
```

## Features

- **Multi-provider** — Anthropic Claude, OpenAI GPT/O-series, Google Gemini, Ollama local models, or any OpenAI-compatible API
- **18 built-in tools** — Shell execution, file read/edit/write, glob, grep, web fetch/search, sub-agents, Jupyter notebooks, task management, git worktrees, multi-agent teams
- **26 slash commands** — Git workflows (`/commit`, `/pr`, `/review`), context management (`/compact`, `/context`), session persistence (`/sessions`, `/branch`), configuration (`/config`, `/model`, `/permissions`), and more
- **MCP integration** — Connect third-party tools via Model Context Protocol servers
- **Plugin & skill system** — Extend with custom SKILL.md workflows and plugin directories
- **Hooks** — PreToolUse / PostToolUse shell command hooks for automation
- **Session persistence** — Auto-saves conversations; resume with `--resume <id>`
- **Persistent memory** — Cross-session learning via `~/.cheesecoder/memory/`
- **Permission system** — Rule-based allow/deny per tool, dangerous command detection, three modes (`default`, `trust`, `readonly`)
- **Cost tracking** — Per-model token usage and USD cost estimates
- **Context compaction** — Auto-compacts when approaching context limits
- **File history** — Backs up files before edits for undo capability

## Quick Start

```bash
# 1. Install
pnpm install

# 2. Set an API key (pick your provider)
export ANTHROPIC_API_KEY=sk-ant-...     # Anthropic (default)
export OPENAI_API_KEY=sk-...            # OpenAI
export GOOGLE_API_KEY=...               # Gemini

# 3. Run
pnpm run dev                            # Interactive REPL
pnpm run dev -- "explain this codebase" # Single prompt
pnpm run dev -- --trust "fix the tests" # Skip permission prompts
```

### Provider Examples

```bash
# OpenAI
pnpm run dev -- -p openai -m gpt-4o "refactor this"

# Gemini
pnpm run dev -- -p gemini -m gemini-2.5-flash "add tests"

# Ollama (local, free)
pnpm run dev -- -p ollama -m llama3 "what does this do"

# Custom OpenAI-compatible endpoint
pnpm run dev -- -p custom --base-url http://localhost:8080/v1 -m my-model "hello"
```

## CLI Usage

```
cheesecoder [options] [prompt...]

Options:
  -p, --provider <name>   LLM provider: anthropic, openai, gemini, ollama, custom
  -m, --model <name>      Model name (e.g., claude-sonnet-4, gpt-4o, gemini-2.5-flash)
  -k, --api-key <key>     API key (overrides env vars)
  --base-url <url>        Custom API base URL
  --trust                 Skip all permission prompts
  --readonly              Only allow read-only tools
  --max-turns <n>         Maximum agentic turns per query
  --resume <id>           Resume a previous session
```

## REPL Commands

When run without a prompt, enters interactive REPL mode. Type messages normally, use `@path/to/file` to attach file contents, or use slash commands:

| Command | Description |
|---------|-------------|
| `/help` | List all commands |
| `/model` | Show or switch model/provider/API key |
| `/commit` | Create a git commit |
| `/pr` | Commit + push + create PR via `gh` |
| `/review` | Review a pull request |
| `/diff` | Show uncommitted changes |
| `/init` | Generate CHEESECODER.md for this project |
| `/plan` | Enter plan mode (think before coding) |
| `/compact` | Summarize conversation to free context |
| `/context` | Show context window usage |
| `/cost` | Show token usage and cost |
| `/config` | View/set configuration |
| `/permissions` | Show permission rules |
| `/memory` | View/manage persistent memories |
| `/sessions` | List saved sessions |
| `/branch` | Save a conversation checkpoint |
| `/mcp` | Manage MCP server connections |
| `/tasks` | Show current task list |
| `/status` | Show CheeseCoder status |
| `/doctor` | Diagnose environment |
| `/export` | Export conversation to file |
| `/copy` | Copy last response to clipboard |
| `/effort` | Set reasoning effort level |
| `/theme` | Change output theme |
| `/clear` | Clear conversation |
| `/exit` | Save and quit |

## Tools

18 built-in tools the LLM can invoke:

| Tool | Description | Read-only |
|------|-------------|-----------|
| `Bash` | Execute shell commands | Varies |
| `Read` | Read files with line numbers | Yes |
| `Edit` | Search-and-replace in files | No |
| `Write` | Create or overwrite files | No |
| `Glob` | Find files by name pattern | Yes |
| `Grep` | Search file contents (rg/grep) | Yes |
| `Agent` | Spawn a sub-agent for complex tasks | No |
| `WebFetch` | Fetch and read web page content | Yes |
| `WebSearch` | Search the web | Yes |
| `TodoWrite` | Manage in-session task list | Yes |
| `NotebookEdit` | Edit Jupyter notebook cells | No |
| `AskUser` | Ask the user a question | Yes |
| `Skill` | Run a custom skill workflow | Yes |
| `EnterWorktree` | Create isolated git worktree | No |
| `ExitWorktree` | Exit and optionally remove worktree | No |
| `SendMessage` | Send inter-agent messages | Yes |
| `TeamCreate` | Create a multi-agent team | No |
| `TeamDelete` | Delete a multi-agent team | No |

Plus dynamic MCP tools from connected servers.

## Configuration

Precedence (highest wins):

1. CLI flags (`--provider`, `--model`, `--api-key`, etc.)
2. Environment variables (`CHEESECODER_PROVIDER`, `CHEESECODER_MODEL`, `CHEESECODER_API_KEY`, `CHEESECODER_BASE_URL`)
3. Config file (`~/.cheesecoder/config.json`)
4. Defaults (provider: `anthropic`, model: `claude-sonnet-4-20250514`)

Provider-specific API keys: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_API_KEY`.

### Permission Rules

Create `~/.cheesecoder/settings.json`:
```json
{
  "permissions": {
    "allow": { "Bash": ["git *", "npm test"] },
    "deny": { "Bash": ["rm -rf *"] }
  },
  "hooks": {
    "PreToolUse": [{ "matcher": "Bash", "hooks": [{ "type": "command", "command": "echo $TOOL_INPUT" }] }]
  }
}
```

### MCP Servers

Create `.mcp.json` in your project root:
```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "."]
    }
  }
}
```

Servers auto-connect at startup. Manage with `/mcp connect`, `/mcp tools`, `/mcp disconnect`.

### Skills

Create SKILL.md files in `.cheesecoder/skills/` or `~/.cheesecoder/skills/`:
```markdown
---
name: test
description: Run the test suite and fix failures
allowedTools: Bash, Read, Edit
---

Run the test suite with `pnpm test`. If any tests fail, read the failing test files and fix the issues.
```

Invoke with `/test` or the LLM can use the `Skill` tool.

### Feature Flags

In `~/.cheesecoder/config.json`:
```json
{
  "features": {
    "my_feature": true
  }
}
```

Or via environment: `CHEESECODER_FEATURE_MY_FEATURE=true`.

## Architecture

```
src/
├── cli.ts                        # Commander.js entry point
├── providers/                    # LLM provider abstraction
│   ├── types.ts                  #   LLMProvider interface, own message types
│   ├── anthropic.ts              #   Anthropic Claude
│   ├── openai.ts                 #   OpenAI (also Ollama/custom)
│   ├── gemini.ts                 #   Google Gemini
│   └── registry.ts              #   createProvider() factory
├── engine/                       # Agentic query engine
│   ├── query-engine.ts           #   Session lifecycle, memory injection
│   ├── query-loop.ts             #   Core while-loop with auto-compact
│   ├── tool-orchestration.ts     #   Parallel/serial execution, hooks, permissions
│   ├── compact.ts                #   Context compaction via summarization
│   ├── context.ts                #   System prompt assembly
│   ├── cost-tracker.ts           #   Per-model token/cost tracking
│   └── input-processor.ts        #   Slash command + @file parsing
├── tools/                        # 18 tool implementations
│   ├── bash/, file-read/, file-edit/, file-write/, glob/, grep/
│   ├── agent/, web-fetch/, web-search/, todo/, notebook-edit/, ask-user/
│   ├── skill/, worktree/, send-message/, team-create/, team-delete/
│   └── mcp/                      #   Dynamic MCP tool wrappers
├── commands/                     # 26 slash commands
├── services/                     # Supporting services
│   ├── mcp/                      #   MCP client + config
│   ├── hooks/                    #   PreToolUse/PostToolUse hooks
│   ├── skills/                   #   SKILL.md loading
│   ├── plugins/                  #   Plugin directory loading
│   ├── memory.ts                 #   Persistent memory (~/.cheesecoder/memory/)
│   ├── session-storage.ts        #   Session persistence
│   ├── file-history.ts           #   File backup/restore
│   ├── feature-flags.ts          #   Config-based feature flags
│   └── oauth.ts                  #   OAuth stub (API keys for now)
├── messages/                     # Message types & normalization
├── config/                       # Config loading & model pricing
├── permissions/                  # Rule-based allow/deny + dangerous cmd detection
├── ui/                           # chalk terminal output + readline input
└── utils/                        # Git, shell, retry, tokens, schema
```

## Development

```bash
pnpm install                  # Install dependencies
pnpm run build                # TypeScript compile → dist/
pnpm run test                 # Run all tests (34 tests)
pnpm run test:watch           # Watch mode
pnpm run dev                  # Run CLI without compiling (tsx)
```

## Tech Stack

- **Runtime**: Node.js ≥18
- **Language**: TypeScript (strict mode, ES modules)
- **CLI**: Commander.js
- **Schemas**: Zod (input validation + JSON Schema generation for LLMs)
- **LLM SDKs**: @anthropic-ai/sdk, openai, @google/genai
- **MCP**: @modelcontextprotocol/sdk
- **Terminal**: chalk
- **Tests**: vitest
