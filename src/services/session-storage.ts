import { readFile, writeFile, readdir, mkdir, stat } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';
import { randomUUID } from 'crypto';
import type { Message } from '../messages/types.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SessionMeta {
  id: string;
  startedAt: string;
  updatedAt: string;
  cwd: string;
  model: string;
  provider: string;
  messageCount: number;
  summary?: string;
}

interface SessionData {
  meta: SessionMeta;
  messages: Message[];
}

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

function getSessionsDir(): string {
  return join(homedir(), '.cheesecoder', 'sessions');
}

function getSessionPath(id: string): string {
  return join(getSessionsDir(), `${id}.json`);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Generate a new session ID. */
export function newSessionId(): string {
  return randomUUID().slice(0, 8);
}

/** Save a session to disk. */
export async function saveSession(
  id: string,
  messages: Message[],
  meta: Omit<SessionMeta, 'id' | 'updatedAt' | 'messageCount'>,
): Promise<void> {
  const dir = getSessionsDir();
  await mkdir(dir, { recursive: true });

  // Build a short summary from the first user message
  let summary: string | undefined;
  for (const msg of messages) {
    if (msg.type === 'user') {
      const text = msg.content
        .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
        .map((b) => b.text)
        .join(' ');
      if (text) {
        summary = text.slice(0, 120);
        break;
      }
    }
  }

  const data: SessionData = {
    meta: {
      ...meta,
      id,
      updatedAt: new Date().toISOString(),
      messageCount: messages.length,
      summary,
    },
    messages,
  };

  await writeFile(getSessionPath(id), JSON.stringify(data), 'utf-8');
}

/** Load a session from disk. */
export async function loadSession(id: string): Promise<SessionData | null> {
  try {
    const raw = await readFile(getSessionPath(id), 'utf-8');
    return JSON.parse(raw) as SessionData;
  } catch {
    return null;
  }
}

/** List recent sessions, most recent first. */
export async function listSessions(limit = 20): Promise<SessionMeta[]> {
  const dir = getSessionsDir();
  try {
    await mkdir(dir, { recursive: true });
    const files = await readdir(dir);
    const jsonFiles = files.filter((f) => f.endsWith('.json'));

    // Load meta from each file
    const metas: SessionMeta[] = [];
    for (const file of jsonFiles) {
      try {
        const raw = await readFile(join(dir, file), 'utf-8');
        const data = JSON.parse(raw) as SessionData;
        metas.push(data.meta);
      } catch {
        // Skip corrupt files
      }
    }

    // Sort by updatedAt descending
    metas.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return metas.slice(0, limit);
  } catch {
    return [];
  }
}
