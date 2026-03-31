# CheeseCoder

A model-agnostic AI coding agent for the terminal. Switch between Anthropic, OpenAI, Google Gemini, Ollama, or any OpenAI-compatible endpoint with a single flag.

```bash
cheesecoder "add error handling to src/api.ts"
cheesecoder --provider openai --model gpt-4o "refactor this function"
cheesecoder --provider gemini --model gemini-2.5-flash "explain this codebase"
cheesecoder --provider ollama --model codellama "review this code"
```

## Features

- **Multi-provider support** — Anthropic Claude, OpenAI GPT/O-series, Google Gemini, Ollama local models, or any OpenAI-compatible API
- **Agentic tool loop** — Streams LLM responses, executes tools (shell, file read/edit/write, grep, glob), feeds results back automatically
- **Permission system** — Three modes: `default` (prompts before writes), `trust` (auto-approve all), `readonly` (block all writes)
- **Cost tracking** — Per-model token usage and USD cost estimates
- **Interactive REPL** — Slash commands (`/model`, `/cost`, `/help`, `/clear`) for in-session control

## Quick Start

```bash
# Install
pnpm install

# Run with Anthropic (default)
export ANTHROPIC_API_KEY=sk-ant-...
pnpm run dev -- "list the files in this directory"

# Run with OpenAI
export OPENAI_API_KEY=sk-...
pnpm run dev -- --provider openai --model gpt-4o "explain this code"

# Run with Gemini
export GOOGLE_API_KEY=...
pnpm run dev -- --provider gemini --model gemini-2.5-flash "summarize this project"

# Run with Ollama (local)
pnpm run dev -- --provider ollama --model llama3 "what does this repo do"

# Interactive mode
pnpm run dev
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
```

When run without a prompt, enters interactive REPL mode with slash commands:

| Command   | Description                          |
|-----------|--------------------------------------|
| `/help`   | Show available commands               |
| `/model`  | Show or switch model/provider/API key |
| `/cost`   | Show token usage and cost             |
| `/clear`  | Clear conversation history            |

## Configuration

Configuration is loaded with this precedence (highest wins):

1. CLI flags (`--provider`, `--model`, `--api-key`, etc.)
2. Environment variables (`CHEESECODER_PROVIDER`, `CHEESECODER_MODEL`, `CHEESECODER_API_KEY`, `CHEESECODER_BASE_URL`)
3. Config file (`~/.cheesecoder/config.json`)
4. Defaults (provider: `anthropic`, model: `claude-sonnet-4-20250514`)

Provider-specific API keys are also respected: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_API_KEY`.

## Tools

CheeseCoder has 6 built-in tools the LLM can invoke:

| Tool    | Description                        | Read-only |
|---------|------------------------------------|-----------|
| `Bash`  | Execute shell commands              | Varies    |
| `Read`  | Read files with line numbers        | Yes       |
| `Edit`  | Search-and-replace in files         | No        |
| `Write` | Create or overwrite files           | No        |
| `Glob`  | Find files by name pattern          | Yes       |
| `Grep`  | Search file contents (rg/grep)      | Yes       |

In `default` permission mode, read-only tools run automatically while write tools prompt for approval.

## Architecture

```
src/
├── cli.ts                    # Commander.js entry point
├── providers/                # LLM provider abstraction
│   ├── types.ts              #   LLMProvider interface, message types
│   ├── anthropic.ts          #   Anthropic Claude
│   ├── openai.ts             #   OpenAI (also Ollama/custom)
│   ├── gemini.ts             #   Google Gemini
│   └── registry.ts           #   createProvider() factory
├── engine/                   # Agentic query engine
│   ├── query-engine.ts       #   Session lifecycle
│   ├── query-loop.ts         #   Core while-loop
│   ├── tool-orchestration.ts #   Parallel/serial tool execution
│   ├── context.ts            #   System prompt assembly
│   └── cost-tracker.ts       #   Token/cost tracking
├── tools/                    # Tool implementations
│   ├── types.ts, build-tool.ts
│   ├── bash/, file-read/, file-edit/
│   ├── file-write/, glob/, grep/
│   └── registry.ts
├── commands/                 # Slash commands
├── messages/                 # Message types & normalization
├── config/                   # Config loading & model pricing
├── permissions/              # Permission types
├── ui/                       # Terminal output & user input
└── utils/                    # Git, shell, retry, schema utils
```

The provider abstraction is the core design: CheeseCoder defines its own message and content block types (`LLMMessage`, `ContentBlock`, `StreamEvent`) independent of any SDK. Each provider maps to/from these types at its boundary, making provider switching transparent to the engine and tools.

## Development

```bash
pnpm install                  # Install dependencies
pnpm run build                # TypeScript compile → dist/
pnpm run test                 # Run all tests
pnpm run test:watch           # Watch mode
pnpm run dev                  # Run CLI without compiling (tsx)
```

## Tech Stack

- **Runtime**: Node.js ≥18
- **Language**: TypeScript (strict mode, ES modules)
- **CLI**: Commander.js
- **Schemas**: Zod (input validation + JSON Schema generation for LLMs)
- **LLM SDKs**: @anthropic-ai/sdk, openai, @google/genai
- **Terminal**: chalk
- **Tests**: vitest
