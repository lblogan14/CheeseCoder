/**
 * Simple config-based feature flags.
 *
 * Replaces the original's GrowthBook integration with a local config approach.
 * Flags can be set in:
 * - ~/.cheesecoder/config.json: { "features": { "flag_name": true } }
 * - Environment variables: CHEESECODER_FEATURE_FLAG_NAME=true
 */

import { readFile } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type FeatureFlags = Record<string, boolean>;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let flags: FeatureFlags = {};
let loaded = false;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Check if a feature flag is enabled. */
export function isFeatureEnabled(name: string): boolean {
  // Environment override always wins
  const envKey = `CHEESECODER_FEATURE_${name.toUpperCase()}`;
  const envVal = process.env[envKey];
  if (envVal !== undefined) {
    return envVal === 'true' || envVal === '1';
  }

  return flags[name] ?? false;
}

/** Set a feature flag at runtime. */
export function setFeatureFlag(name: string, enabled: boolean): void {
  flags[name] = enabled;
}

/** Get all current feature flags. */
export function getAllFeatureFlags(): FeatureFlags {
  return { ...flags };
}

/** Load feature flags from config file. Called once at startup. */
export async function loadFeatureFlags(): Promise<void> {
  if (loaded) return;
  loaded = true;

  try {
    const configPath = join(homedir(), '.cheesecoder', 'config.json');
    const raw = await readFile(configPath, 'utf-8');
    const config = JSON.parse(raw);
    if (config.features && typeof config.features === 'object') {
      for (const [key, value] of Object.entries(config.features)) {
        if (typeof value === 'boolean') {
          flags[key] = value;
        }
      }
    }
  } catch {
    // No config file or no features section
  }
}
