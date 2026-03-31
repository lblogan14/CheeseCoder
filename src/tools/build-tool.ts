import type { z } from 'zod';
import type { Tool, ToolDef } from './types.js';

/**
 * Build a Tool with sensible defaults.
 * Tool authors only need to implement what differs from the defaults.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildTool<Input extends z.ZodObject<any>, Output>(
  def: ToolDef<Input, Output>,
): Tool<Input, Output> {
  return {
    isReadOnly: () => false,
    isConcurrencySafe: () => false,
    isEnabled: () => true,
    formatForDisplay: () => def.name,
    ...def,
  };
}
