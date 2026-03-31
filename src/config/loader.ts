import { readFile } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';
import type { CheeseCoderConfig } from './types.js';
import { DEFAULT_CONFIG } from './types.js';
import type { PermissionMode } from '../permissions/types.js';

interface CLIOptions {
  provider?: string;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  trust?: boolean;
  readonly?: boolean;
  maxTurns?: number;
}

/**
 * Load configuration from multiple sources with precedence:
 * defaults < config file < env vars < CLI flags
 */
export async function loadConfig(cliOptions: CLIOptions): Promise<CheeseCoderConfig> {
  // Start with defaults
  const config: CheeseCoderConfig = {
    ...DEFAULT_CONFIG,
    cwd: process.cwd(),
  };

  // Load config file
  const fileConfig = await loadConfigFile();
  if (fileConfig) {
    if (fileConfig.provider) config.provider = fileConfig.provider;
    if (fileConfig.model) config.model = fileConfig.model;
    if (fileConfig.apiKey) config.apiKey = fileConfig.apiKey;
    if (fileConfig.baseUrl) config.baseUrl = fileConfig.baseUrl;
    if (fileConfig.maxTokens) config.maxTokens = fileConfig.maxTokens;
    if (fileConfig.maxTurns) config.maxTurns = fileConfig.maxTurns;
  }

  // Environment variables
  if (process.env['CHEESECODER_PROVIDER']) config.provider = process.env['CHEESECODER_PROVIDER'];
  if (process.env['CHEESECODER_MODEL']) config.model = process.env['CHEESECODER_MODEL'];
  if (process.env['CHEESECODER_API_KEY']) config.apiKey = process.env['CHEESECODER_API_KEY'];
  if (process.env['CHEESECODER_BASE_URL']) config.baseUrl = process.env['CHEESECODER_BASE_URL'];

  // CLI flags (highest precedence)
  if (cliOptions.provider) config.provider = cliOptions.provider;
  if (cliOptions.model) config.model = cliOptions.model;
  if (cliOptions.apiKey) config.apiKey = cliOptions.apiKey;
  if (cliOptions.baseUrl) config.baseUrl = cliOptions.baseUrl;
  if (cliOptions.maxTurns) config.maxTurns = cliOptions.maxTurns;

  // Permission mode
  if (cliOptions.trust) config.permissionMode = 'trust';
  else if (cliOptions.readonly) config.permissionMode = 'readonly';

  return config;
}

async function loadConfigFile(): Promise<Partial<CheeseCoderConfig> | null> {
  const configPath = join(homedir(), '.cheesecoder', 'config.json');
  try {
    const raw = await readFile(configPath, 'utf-8');
    return JSON.parse(raw) as Partial<CheeseCoderConfig>;
  } catch {
    return null;
  }
}
