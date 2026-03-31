import { readFile, writeFile } from 'fs/promises';
import { resolve, isAbsolute } from 'path';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { buildTool } from '../build-tool.js';
import type { ToolResult, ToolResultContent } from '../types.js';

const inputSchema = z.object({
  notebook_path: z
    .string()
    .describe('Absolute path to the .ipynb notebook file.'),
  edit_mode: z
    .enum(['replace', 'insert', 'delete'])
    .optional()
    .default('replace')
    .describe('Edit mode: replace cell content, insert a new cell, or delete a cell.'),
  cell_id: z
    .string()
    .optional()
    .describe('ID of the cell to edit. For insert mode, the new cell is inserted after this cell.'),
  new_source: z
    .string()
    .optional()
    .describe('New source content for the cell. Required for replace and insert modes.'),
  cell_type: z
    .enum(['code', 'markdown'])
    .optional()
    .describe('Cell type (required for insert mode).'),
});

interface NotebookCell {
  id?: string;
  cell_type: string;
  source: string | string[];
  metadata: Record<string, unknown>;
  outputs?: unknown[];
  execution_count?: number | null;
}

interface Notebook {
  cells: NotebookCell[];
  metadata: Record<string, unknown>;
  nbformat: number;
  nbformat_minor: number;
}

export interface NotebookEditOutput {
  filePath: string;
  editMode: string;
  cellIndex: number;
  totalCells: number;
}

export const NotebookEditTool = buildTool({
  name: 'NotebookEdit',
  description:
    'Edit Jupyter notebook (.ipynb) cells. Can replace cell content, insert new cells, or delete cells.',
  inputSchema,

  async validateInput(input) {
    if ((input.edit_mode === 'replace' || input.edit_mode === 'insert') && !input.new_source) {
      return { valid: false, message: 'new_source is required for replace and insert modes.' };
    }
    if (input.edit_mode === 'insert' && !input.cell_type) {
      return { valid: false, message: 'cell_type is required for insert mode.' };
    }
    return { valid: true };
  },

  async call(input, context): Promise<ToolResult<NotebookEditOutput>> {
    const filePath = isAbsolute(input.notebook_path)
      ? input.notebook_path
      : resolve(context.cwd, input.notebook_path);

    const raw = await readFile(filePath, 'utf-8');
    const notebook: Notebook = JSON.parse(raw);

    const editMode = input.edit_mode ?? 'replace';
    let cellIndex = -1;

    // Find cell by ID
    if (input.cell_id) {
      cellIndex = notebook.cells.findIndex(
        (c) => c.id === input.cell_id || `cell-${notebook.cells.indexOf(c)}` === input.cell_id,
      );
      if (cellIndex === -1) {
        // Try parsing as numeric index
        const numMatch = input.cell_id.match(/^(?:cell-)?(\d+)$/);
        if (numMatch) {
          cellIndex = parseInt(numMatch[1]!, 10);
        }
      }
    }

    switch (editMode) {
      case 'replace': {
        if (cellIndex < 0 || cellIndex >= notebook.cells.length) {
          throw new Error(`Cell not found: ${input.cell_id}`);
        }
        const cell = notebook.cells[cellIndex]!;
        cell.source = input.new_source!;
        if (cell.cell_type === 'code') {
          cell.execution_count = null;
          cell.outputs = [];
        }
        break;
      }

      case 'insert': {
        const insertAt = cellIndex >= 0 ? cellIndex + 1 : notebook.cells.length;
        const newCell: NotebookCell = {
          id: randomUUID().slice(0, 8),
          cell_type: input.cell_type ?? 'code',
          source: input.new_source!,
          metadata: {},
          ...(input.cell_type !== 'markdown'
            ? { outputs: [], execution_count: null }
            : {}),
        };
        notebook.cells.splice(insertAt, 0, newCell);
        cellIndex = insertAt;
        break;
      }

      case 'delete': {
        if (cellIndex < 0 || cellIndex >= notebook.cells.length) {
          throw new Error(`Cell not found: ${input.cell_id}`);
        }
        notebook.cells.splice(cellIndex, 1);
        break;
      }
    }

    await writeFile(filePath, JSON.stringify(notebook, null, 1), 'utf-8');

    return {
      data: {
        filePath,
        editMode,
        cellIndex,
        totalCells: notebook.cells.length,
      },
    };
  },

  formatResult(output: ToolResult<NotebookEditOutput>): ToolResultContent {
    const { filePath, editMode, cellIndex, totalCells } = output.data;
    return {
      type: 'text',
      text: `Notebook ${editMode}: cell ${cellIndex} in ${filePath} (${totalCells} cells total)`,
    };
  },

  isReadOnly() {
    return false;
  },

  checkPermissions(input, context) {
    if (context.permissionMode === 'trust') {
      return Promise.resolve({ behavior: 'allow' as const });
    }
    if (context.permissionMode === 'readonly') {
      return Promise.resolve({
        behavior: 'deny' as const,
        reason: 'Read-only mode: notebook editing is not allowed.',
      });
    }
    return Promise.resolve({
      behavior: 'ask' as const,
      message: `Edit notebook ${input.notebook_path} (${input.edit_mode ?? 'replace'})`,
    });
  },

  formatForDisplay(input) {
    return `NotebookEdit ${input.notebook_path}`;
  },
});
