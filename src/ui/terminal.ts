import chalk from 'chalk';
import type { LoopEvent } from '../engine/query-loop.js';
import type { EngineEvent } from '../engine/query-engine.js';

/** Format and print a stream event to the terminal. */
export function handleEngineEvent(event: EngineEvent): void {
  switch (event.type) {
    case 'session_start':
      break;

    case 'stream_event': {
      const se = event.event;
      if (se.type === 'content_block_delta') {
        if (se.delta.type === 'text_delta') {
          process.stdout.write(se.delta.text);
        }
      }
      break;
    }

    case 'tool_start':
      process.stdout.write(
        `\n${chalk.cyan('⬤')} ${chalk.bold(event.toolName)}\n`,
      );
      break;

    case 'tool_end': {
      const color = event.isError ? chalk.red : chalk.dim;
      const lines = event.result.split('\n');
      const preview = lines.length > 20
        ? lines.slice(0, 20).join('\n') + `\n... (${lines.length - 20} more lines)`
        : event.result;
      process.stdout.write(color(preview) + '\n');
      break;
    }

    case 'message':
      // Only print newline after assistant messages (text was already streamed)
      if (event.message.type === 'assistant') {
        process.stdout.write('\n');
      }
      break;

    case 'session_end':
      if (event.reason.reason === 'max_turns') {
        console.log(chalk.yellow(`\nReached maximum turns (${event.reason.turnCount}).`));
      } else if (event.reason.reason === 'budget_exceeded') {
        console.log(chalk.yellow('\nBudget limit reached.'));
      }
      break;
  }
}

/** Print a user prompt indicator. */
export function printPrompt(): void {
  process.stdout.write(chalk.green('\n> '));
}

/** Print an error message. */
export function printError(message: string): void {
  console.error(chalk.red(`Error: ${message}`));
}

/** Print an info message. */
export function printInfo(message: string): void {
  console.log(chalk.dim(message));
}

/** Print a success message. */
export function printSuccess(message: string): void {
  console.log(chalk.green(message));
}

/** Print the welcome banner. */
export function printBanner(model: string, provider: string): void {
  console.log(chalk.bold('🧀 CheeseCoder') + chalk.dim(` (${provider}/${model})`));
  console.log(chalk.dim('Type your message or /help for commands. Ctrl+C to exit.\n'));
}
