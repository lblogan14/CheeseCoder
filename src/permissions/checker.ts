import { readFile } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';
import type { PermissionMode, PermissionResult } from './types.js';
import type { Tool, ToolContext } from '../tools/types.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PermissionRules {
  alwaysAllow: Record<string, string[]>; // toolName -> patterns
  alwaysDeny: Record<string, string[]>;
}

// ---------------------------------------------------------------------------
// Dangerous bash patterns
// ---------------------------------------------------------------------------

const DANGEROUS_BASH_PATTERNS = [
  /\brm\s+(-[rRf]+\s+)*\//,        // rm -rf /
  /\brm\s+(-[rRf]+\s+)*~\//,       // rm -rf ~/
  /\bdd\s+.*\bof=/,                 // dd writing to device
  /\bmkfs\b/,                       // filesystem format
  /\b>\s*\/dev\/sd/,                // writing to raw device
  /\bgit\s+push\s+.*--force/,      // force push
  /\bgit\s+reset\s+--hard/,        // destructive reset
  /\bgit\s+clean\s+-[dfx]+/,       // destructive clean
  /\bchmod\s+-R\s+777/,            // insecure permissions
  /\bcurl\s+.*\|\s*(ba)?sh/,       // pipe curl to shell
  /\bwget\s+.*\|\s*(ba)?sh/,       // pipe wget to shell
];

/** Check if a bash command matches known dangerous patterns. */
export function isDangerousCommand(command: string): boolean {
  return DANGEROUS_BASH_PATTERNS.some((p) => p.test(command));
}

// ---------------------------------------------------------------------------
// Settings file
// ---------------------------------------------------------------------------

interface SettingsJson {
  permissions?: {
    allow?: Record<string, string[]>;
    deny?: Record<string, string[]>;
  };
}

/** Load permission rules from settings file. */
export async function loadPermissionRules(): Promise<PermissionRules> {
  const rules: PermissionRules = { alwaysAllow: {}, alwaysDeny: {} };

  // Try project settings
  try {
    const raw = await readFile(join(process.cwd(), '.cheesecoder', 'settings.json'), 'utf-8');
    const settings = JSON.parse(raw) as SettingsJson;
    mergeRules(rules, settings);
  } catch {
    // No project settings
  }

  // Try user settings (higher precedence)
  try {
    const raw = await readFile(
      join(homedir(), '.cheesecoder', 'settings.json'),
      'utf-8',
    );
    const settings = JSON.parse(raw) as SettingsJson;
    mergeRules(rules, settings);
  } catch {
    // No user settings
  }

  return rules;
}

function mergeRules(rules: PermissionRules, settings: SettingsJson): void {
  if (settings.permissions?.allow) {
    for (const [tool, patterns] of Object.entries(settings.permissions.allow)) {
      if (!rules.alwaysAllow[tool]) rules.alwaysAllow[tool] = [];
      rules.alwaysAllow[tool]!.push(...patterns);
    }
  }
  if (settings.permissions?.deny) {
    for (const [tool, patterns] of Object.entries(settings.permissions.deny)) {
      if (!rules.alwaysDeny[tool]) rules.alwaysDeny[tool] = [];
      rules.alwaysDeny[tool]!.push(...patterns);
    }
  }
}

// ---------------------------------------------------------------------------
// Permission checking
// ---------------------------------------------------------------------------

/**
 * Check if a tool use is permitted, consulting rules and mode.
 *
 * Priority: deny rules > allow rules > mode-based defaults.
 */
export function checkPermission(
  tool: Tool,
  input: Record<string, unknown>,
  mode: PermissionMode,
  rules: PermissionRules,
): PermissionResult {
  const toolName = tool.name;

  // 1. Check deny rules
  const denyPatterns = rules.alwaysDeny[toolName];
  if (denyPatterns?.length) {
    const matchValue = getMatchValue(tool, input);
    for (const pattern of denyPatterns) {
      if (matchesPattern(matchValue, pattern)) {
        return { behavior: 'deny', reason: `Denied by rule: ${toolName} / ${pattern}` };
      }
    }
  }

  // 2. Check allow rules
  const allowPatterns = rules.alwaysAllow[toolName];
  if (allowPatterns?.length) {
    const matchValue = getMatchValue(tool, input);
    for (const pattern of allowPatterns) {
      if (matchesPattern(matchValue, pattern)) {
        return { behavior: 'allow' };
      }
    }
  }

  // 3. Bash-specific: block dangerous commands regardless of mode
  if (toolName === 'Bash' && typeof input['command'] === 'string') {
    if (isDangerousCommand(input['command'])) {
      return {
        behavior: 'ask',
        message: `⚠️ Potentially dangerous command: ${input['command']}`,
      };
    }
  }

  // 4. Mode-based defaults
  switch (mode) {
    case 'trust':
      return { behavior: 'allow' };
    case 'readonly':
      if (tool.isReadOnly?.(input)) {
        return { behavior: 'allow' };
      }
      return { behavior: 'deny', reason: 'Read-only mode: write operations are not allowed.' };
    case 'default':
    default:
      if (tool.isReadOnly?.(input)) {
        return { behavior: 'allow' };
      }
      return {
        behavior: 'ask',
        message: `Allow ${toolName}?`,
      };
  }
}

// ---------------------------------------------------------------------------
// Pattern matching
// ---------------------------------------------------------------------------

/** Get the value to match against patterns for a given tool. */
function getMatchValue(tool: Tool, input: Record<string, unknown>): string {
  switch (tool.name) {
    case 'Bash':
      return (input['command'] as string) ?? '';
    case 'Edit':
    case 'Write':
    case 'Read':
      return (input['file_path'] as string) ?? '';
    case 'Glob':
      return (input['pattern'] as string) ?? '';
    case 'Grep':
      return (input['pattern'] as string) ?? '';
    default:
      return JSON.stringify(input);
  }
}

/** Match a value against a wildcard pattern (supports * and **). */
export function matchesPattern(value: string, pattern: string): boolean {
  // Exact match
  if (value === pattern) return true;

  // Convert glob pattern to regex
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '{{GLOBSTAR}}')
    .replace(/\*/g, '[^/]*')
    .replace(/\{\{GLOBSTAR\}\}/g, '.*');

  const regex = new RegExp(`^${escaped}$`);
  return regex.test(value);
}
