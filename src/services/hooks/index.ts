/**
 * Hook system — run shell commands or scripts before/after tool execution.
 *
 * Hooks are configured in .cheesecoder/settings.json:
 * {
 *   "hooks": {
 *     "PreToolUse": [{ "matcher": "Bash", "hooks": [{ "type": "command", "command": "echo $TOOL_INPUT" }] }],
 *     "PostToolUse": [{ "matcher": "*", "hooks": [{ "type": "command", "command": "logger $TOOL_NAME" }] }]
 *   }
 * }
 */

import { execFile } from 'child_process';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type HookEvent =
  | 'PreToolUse'
  | 'PostToolUse'
  | 'UserPromptSubmit'
  | 'SessionStart'
  | 'SessionEnd';

export interface HookCommand {
  type: 'command';
  command: string;
  /** Pattern to match (e.g., tool name). "*" matches all. */
  if?: string;
  timeout?: number;
}

export interface HookMatcher {
  matcher?: string;
  hooks: HookCommand[];
}

export type HooksConfig = Partial<Record<HookEvent, HookMatcher[]>>;

export interface HookResult {
  /** Whether to continue with the operation. Default: true. */
  continue: boolean;
  /** Reason for blocking (if continue=false). */
  reason?: string;
  /** Modified tool input (for PreToolUse). */
  updatedInput?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Hook registry
// ---------------------------------------------------------------------------

let hooksConfig: HooksConfig = {};

export function setHooksConfig(config: HooksConfig): void {
  hooksConfig = config;
}

export function getHooksConfig(): HooksConfig {
  return hooksConfig;
}

// ---------------------------------------------------------------------------
// Hook execution
// ---------------------------------------------------------------------------

/**
 * Fire a hook event and collect results.
 */
export async function fireHook(
  event: HookEvent,
  context: {
    toolName?: string;
    toolInput?: Record<string, unknown>;
    toolOutput?: string;
    userMessage?: string;
  },
): Promise<HookResult> {
  const matchers = hooksConfig[event];
  if (!matchers || matchers.length === 0) {
    return { continue: true };
  }

  for (const matcher of matchers) {
    // Check if this matcher applies
    if (matcher.matcher && matcher.matcher !== '*' && matcher.matcher !== context.toolName) {
      continue;
    }

    for (const hook of matcher.hooks) {
      if (hook.type !== 'command') continue;

      // Check if-condition
      if (hook.if && hook.if !== '*' && hook.if !== context.toolName) {
        continue;
      }

      const result = await executeHookCommand(hook, context);
      if (!result.continue) {
        return result;
      }
    }
  }

  return { continue: true };
}

async function executeHookCommand(
  hook: HookCommand,
  context: {
    toolName?: string;
    toolInput?: Record<string, unknown>;
    toolOutput?: string;
    userMessage?: string;
  },
): Promise<HookResult> {
  return new Promise((resolve) => {
    const env = {
      ...process.env,
      TOOL_NAME: context.toolName ?? '',
      TOOL_INPUT: JSON.stringify(context.toolInput ?? {}),
      TOOL_OUTPUT: context.toolOutput ?? '',
      USER_MESSAGE: context.userMessage ?? '',
    };

    const timeout = (hook.timeout ?? 30) * 1000;

    execFile('bash', ['-c', hook.command], { env, timeout }, (error, stdout, stderr) => {
      if (error) {
        // Non-zero exit = block the operation
        const reason = stdout.trim() || stderr.trim() || 'Hook command failed';
        resolve({ continue: false, reason });
        return;
      }

      // Try to parse JSON response
      const trimmed = stdout.trim();
      if (trimmed.startsWith('{')) {
        try {
          const parsed = JSON.parse(trimmed);
          resolve({
            continue: parsed.continue !== false,
            reason: parsed.reason ?? parsed.stopReason,
            updatedInput: parsed.updatedInput,
          });
          return;
        } catch {
          // Not JSON — treat as success
        }
      }

      resolve({ continue: true });
    });
  });
}
