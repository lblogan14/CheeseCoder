import type { z } from 'zod';
import type { CheeseCoderConfig } from '../config/types.js';
import type { PermissionMode, PermissionResult } from '../permissions/types.js';

// ---------------------------------------------------------------------------
// Tool context — passed to every tool invocation
// ---------------------------------------------------------------------------

export interface ToolContext {
  cwd: string;
  abortSignal: AbortSignal;
  permissionMode: PermissionMode;
  config: CheeseCoderConfig;
}

// ---------------------------------------------------------------------------
// Tool result
// ---------------------------------------------------------------------------

export interface ToolResult<T = unknown> {
  data: T;
}

// ---------------------------------------------------------------------------
// Tool result content (for sending back to the model)
// ---------------------------------------------------------------------------

export type ToolResultContent =
  | { type: 'text'; text: string }
  | { type: 'error'; text: string };

// ---------------------------------------------------------------------------
// Validation result
// ---------------------------------------------------------------------------

export type ValidationResult =
  | { valid: true }
  | { valid: false; message: string };

// ---------------------------------------------------------------------------
// Tool interface
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface Tool<Input extends z.ZodObject<any> = z.ZodObject<any>, Output = unknown> {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Input;

  /** Execute the tool. */
  call(input: z.infer<Input>, context: ToolContext): Promise<ToolResult<Output>>;

  /** Convert tool output to content block(s) for the model. */
  formatResult(output: ToolResult<Output>): ToolResultContent;

  /** Whether this tool only reads state (no side effects). Defaults to false. */
  isReadOnly?(input: z.infer<Input>): boolean;

  /** Whether multiple instances can safely run in parallel. Defaults to false. */
  isConcurrencySafe?(input: z.infer<Input>): boolean;

  /** Runtime check for whether this tool is available. Defaults to true. */
  isEnabled?(): boolean;

  /** Pre-execution input validation. */
  validateInput?(input: z.infer<Input>, context: ToolContext): Promise<ValidationResult>;

  /** Tool-specific permission check. */
  checkPermissions?(
    input: z.infer<Input>,
    context: ToolContext,
  ): Promise<PermissionResult>;

  /** Short display string for terminal output (e.g. "Edit src/foo.ts"). */
  formatForDisplay?(input: z.infer<Input>): string;
}

// ---------------------------------------------------------------------------
// Tool definition — used with buildTool() to provide defaults
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ToolDef<Input extends z.ZodObject<any> = z.ZodObject<any>, Output = unknown> = {
  name: string;
  description: string;
  inputSchema: Input;
  call: Tool<Input, Output>['call'];
  formatResult: Tool<Input, Output>['formatResult'];
} & Partial<
  Pick<
    Tool<Input, Output>,
    | 'isReadOnly'
    | 'isConcurrencySafe'
    | 'isEnabled'
    | 'validateInput'
    | 'checkPermissions'
    | 'formatForDisplay'
  >
>;
