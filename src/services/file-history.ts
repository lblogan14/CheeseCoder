/**
 * File history — track file edits with backups for undo.
 *
 * Before each tool modifies a file, a backup is saved to
 * ~/.cheesecoder/file-history/{sessionId}/{hash}. Snapshots record
 * which backup corresponds to which message.
 */

import { readFile, writeFile, copyFile, mkdir, stat } from 'fs/promises';
import { join, dirname } from 'path';
import { homedir } from 'os';
import { createHash } from 'crypto';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FileBackup {
  filePath: string;
  backupPath: string;
  timestamp: number;
}

export interface FileSnapshot {
  messageId: string;
  timestamp: number;
  files: Record<string, FileBackup>;
}

export interface FileHistoryState {
  sessionId: string;
  snapshots: FileSnapshot[];
  trackedFiles: Set<string>;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let state: FileHistoryState | null = null;

export function initFileHistory(sessionId: string): void {
  state = {
    sessionId,
    snapshots: [],
    trackedFiles: new Set(),
  };
}

export function getFileHistoryState(): FileHistoryState | null {
  return state;
}

// ---------------------------------------------------------------------------
// Backup operations
// ---------------------------------------------------------------------------

function getBackupDir(): string {
  if (!state) throw new Error('File history not initialized');
  return join(homedir(), '.cheesecoder', 'file-history', state.sessionId);
}

/**
 * Create a backup of a file before it's modified.
 * Returns the backup path, or null if the file doesn't exist.
 */
export async function backupFile(filePath: string): Promise<FileBackup | null> {
  if (!state) return null;

  try {
    await stat(filePath);
  } catch {
    // File doesn't exist yet — record as "new file" (no backup needed)
    state.trackedFiles.add(filePath);
    return null;
  }

  const content = await readFile(filePath);
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 16);
  const backupDir = getBackupDir();
  await mkdir(backupDir, { recursive: true });

  const backupPath = join(backupDir, hash);

  // Only copy if not already backed up (dedup by hash)
  try {
    await stat(backupPath);
  } catch {
    await copyFile(filePath, backupPath);
  }

  const backup: FileBackup = {
    filePath,
    backupPath,
    timestamp: Date.now(),
  };

  state.trackedFiles.add(filePath);
  return backup;
}

/**
 * Take a snapshot of all tracked files at a given message boundary.
 */
export async function takeSnapshot(messageId: string): Promise<FileSnapshot | null> {
  if (!state) return null;

  const files: Record<string, FileBackup> = {};
  for (const filePath of state.trackedFiles) {
    const backup = await backupFile(filePath);
    if (backup) {
      files[filePath] = backup;
    }
  }

  const snapshot: FileSnapshot = {
    messageId,
    timestamp: Date.now(),
    files,
  };

  state.snapshots.push(snapshot);

  // Keep max 100 snapshots
  if (state.snapshots.length > 100) {
    state.snapshots.shift();
  }

  return snapshot;
}

/**
 * Restore a file from a specific snapshot.
 */
export async function restoreFile(
  filePath: string,
  snapshotIndex: number,
): Promise<boolean> {
  if (!state) return false;

  const snapshot = state.snapshots[snapshotIndex];
  if (!snapshot) return false;

  const backup = snapshot.files[filePath];
  if (!backup) return false;

  await mkdir(dirname(filePath), { recursive: true });
  await copyFile(backup.backupPath, filePath);
  return true;
}

/**
 * Get diff stats between two snapshots.
 */
export function getSnapshotCount(): number {
  return state?.snapshots.length ?? 0;
}
