import type { PermissionMode } from '../permissions/types.js';

export interface CheeseCoderConfig {
  provider: string;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  maxTokens: number;
  maxTurns: number;
  maxBudgetUsd?: number;
  permissionMode: PermissionMode;
  cwd: string;
}

export const DEFAULT_CONFIG: Omit<CheeseCoderConfig, 'cwd'> = {
  provider: 'anthropic',
  model: 'claude-sonnet-4-20250514',
  maxTokens: 16384,
  maxTurns: 100,
  permissionMode: 'default',
};
