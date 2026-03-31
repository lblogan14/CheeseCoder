import { execFile } from 'child_process';

function exec(
  command: string,
  args: string[],
  cwd: string,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { cwd, timeout: 10_000 }, (error, stdout, stderr) => {
      if (error) reject(error);
      else resolve({ stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

export async function isGitRepo(cwd: string): Promise<boolean> {
  try {
    await exec('git', ['rev-parse', '--git-dir'], cwd);
    return true;
  } catch {
    return false;
  }
}

export async function getBranch(cwd: string): Promise<string | null> {
  try {
    const { stdout } = await exec('git', ['branch', '--show-current'], cwd);
    return stdout || null;
  } catch {
    return null;
  }
}

export async function getDefaultBranch(cwd: string): Promise<string> {
  try {
    const { stdout } = await exec(
      'git',
      ['rev-parse', '--verify', '--quiet', 'main'],
      cwd,
    );
    if (stdout !== '') return 'main';
  } catch {
    // fall through
  }
  try {
    const { stdout } = await exec(
      'git',
      ['rev-parse', '--verify', '--quiet', 'master'],
      cwd,
    );
    if (stdout !== '') return 'master';
  } catch {
    // fall through
  }
  return 'main';
}

export async function getGitStatus(cwd: string): Promise<string | null> {
  try {
    const { stdout } = await exec('git', ['status', '--short'], cwd);
    return stdout.slice(0, 2000) || null;
  } catch {
    return null;
  }
}

export async function getRecentCommits(
  cwd: string,
  count = 5,
): Promise<string | null> {
  try {
    const { stdout } = await exec(
      'git',
      ['log', '--oneline', `-n`, String(count)],
      cwd,
    );
    return stdout || null;
  } catch {
    return null;
  }
}

export async function getGitUserName(cwd: string): Promise<string | null> {
  try {
    const { stdout } = await exec('git', ['config', 'user.name'], cwd);
    return stdout || null;
  } catch {
    return null;
  }
}
