import type { CheeseCoderConfig } from '../config/types.js';
import type { Message } from '../messages/types.js';

export interface CommandContext {
  config: CheeseCoderConfig;
  messages: Message[];
  cwd: string;
}

interface CommandBase {
  name: string;
  description: string;
  aliases?: string[];
  isEnabled?(): boolean;
}

/** Generates content that gets sent to the LLM as a user message. */
export interface PromptCommand extends CommandBase {
  type: 'prompt';
  getPromptContent(args: string, context: CommandContext): Promise<string>;
  /** Restrict which tools the LLM can use for this command. */
  allowedTools?: string[];
}

/** Executes locally and returns text to display. */
export interface LocalCommand extends CommandBase {
  type: 'local';
  execute(args: string, context: CommandContext): Promise<string>;
}

export type Command = PromptCommand | LocalCommand;
