/**
 * Simplified permission model for CheeseCoder.
 *
 * Three modes:
 * - default: read-only tools auto-allowed, write tools prompt the user
 * - trust:   all tools auto-allowed (no prompts)
 * - readonly: only read-only tools allowed, write tools denied
 */

export type PermissionMode = 'default' | 'trust' | 'readonly';

export type PermissionResult =
  | { behavior: 'allow' }
  | { behavior: 'deny'; reason: string }
  | { behavior: 'ask'; message: string };
