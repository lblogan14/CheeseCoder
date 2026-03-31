import { readFile, writeFile, readdir, mkdir, stat } from 'fs/promises';
import { join, relative } from 'path';
import { homedir } from 'os';

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

function getMemoryDir(): string {
  return join(homedir(), '.cheesecoder', 'memory');
}

function getMemoryIndexPath(): string {
  return join(getMemoryDir(), 'MEMORY.md');
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface MemoryEntry {
  filename: string;
  name: string;
  description: string;
  type: 'user' | 'project' | 'feedback' | 'reference';
  content: string;
}

interface MemoryFrontmatter {
  name: string;
  description: string;
  type: string;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Ensure memory directory and index exist. */
export async function ensureMemoryDir(): Promise<void> {
  const dir = getMemoryDir();
  await mkdir(dir, { recursive: true });

  try {
    await stat(getMemoryIndexPath());
  } catch {
    await writeFile(
      getMemoryIndexPath(),
      '# Memory Index\n\nMemory entries are listed below.\n',
      'utf-8',
    );
  }
}

/** Load memory prompt for injection into the system prompt. */
export async function loadMemoryPrompt(): Promise<string | null> {
  try {
    const entries = await listMemories();
    if (entries.length === 0) return null;

    const parts = ['# Persistent Memory\n'];
    for (const entry of entries) {
      parts.push(`## ${entry.name} (${entry.type})`);
      parts.push(entry.content);
      parts.push('');
    }
    return parts.join('\n');
  } catch {
    return null;
  }
}

/** List all memory entries. */
export async function listMemories(): Promise<MemoryEntry[]> {
  const dir = getMemoryDir();
  try {
    const files = await readdir(dir);
    const mdFiles = files.filter((f) => f.endsWith('.md') && f !== 'MEMORY.md');

    const entries: MemoryEntry[] = [];
    for (const file of mdFiles) {
      try {
        const raw = await readFile(join(dir, file), 'utf-8');
        const parsed = parseFrontmatter(raw);
        if (parsed) {
          entries.push({
            filename: file,
            name: parsed.frontmatter.name || file.replace('.md', ''),
            description: parsed.frontmatter.description || '',
            type: (parsed.frontmatter.type as MemoryEntry['type']) || 'project',
            content: parsed.body,
          });
        }
      } catch {
        // Skip unparseable files
      }
    }

    return entries;
  } catch {
    return [];
  }
}

/** Save a new memory entry. */
export async function saveMemory(
  filename: string,
  entry: Omit<MemoryEntry, 'filename'>,
): Promise<void> {
  await ensureMemoryDir();

  const fullFilename = filename.endsWith('.md') ? filename : `${filename}.md`;
  const content = [
    '---',
    `name: ${entry.name}`,
    `description: ${entry.description}`,
    `type: ${entry.type}`,
    '---',
    '',
    entry.content,
  ].join('\n');

  await writeFile(join(getMemoryDir(), fullFilename), content, 'utf-8');
  await updateIndex(fullFilename, entry.name, entry.description);
}

/** Delete a memory entry. */
export async function deleteMemory(filename: string): Promise<boolean> {
  const { unlink } = await import('fs/promises');
  const fullFilename = filename.endsWith('.md') ? filename : `${filename}.md`;
  try {
    await unlink(join(getMemoryDir(), fullFilename));
    return true;
  } catch {
    return false;
  }
}

/** Load the memory index (MEMORY.md). */
export async function loadMemoryIndex(): Promise<string> {
  try {
    return await readFile(getMemoryIndexPath(), 'utf-8');
  } catch {
    return '# Memory Index\n\n(No memories saved yet)\n';
  }
}

// ---------------------------------------------------------------------------
// Frontmatter parsing
// ---------------------------------------------------------------------------

function parseFrontmatter(
  raw: string,
): { frontmatter: MemoryFrontmatter; body: string } | null {
  if (!raw.startsWith('---')) {
    return { frontmatter: { name: '', description: '', type: 'project' }, body: raw };
  }

  const endIdx = raw.indexOf('---', 3);
  if (endIdx === -1) return null;

  const fmBlock = raw.slice(3, endIdx).trim();
  const body = raw.slice(endIdx + 3).trim();

  const fm: Record<string, string> = {};
  for (const line of fmBlock.split('\n')) {
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0) {
      const key = line.slice(0, colonIdx).trim();
      const value = line.slice(colonIdx + 1).trim();
      fm[key] = value;
    }
  }

  return {
    frontmatter: {
      name: fm['name'] ?? '',
      description: fm['description'] ?? '',
      type: fm['type'] ?? 'project',
    },
    body,
  };
}

// ---------------------------------------------------------------------------
// Index management
// ---------------------------------------------------------------------------

async function updateIndex(filename: string, name: string, description: string): Promise<void> {
  const indexPath = getMemoryIndexPath();
  let index: string;
  try {
    index = await readFile(indexPath, 'utf-8');
  } catch {
    index = '# Memory Index\n\n';
  }

  const entry = `- [${name}](${filename}) — ${description}`;

  // Check if entry already exists and update it
  const lines = index.split('\n');
  const existingIdx = lines.findIndex((l) => l.includes(`(${filename})`));
  if (existingIdx >= 0) {
    lines[existingIdx] = entry;
    await writeFile(indexPath, lines.join('\n'), 'utf-8');
  } else {
    // Append
    await writeFile(indexPath, index.trimEnd() + '\n' + entry + '\n', 'utf-8');
  }
}
