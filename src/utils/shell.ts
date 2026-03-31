import { execFile, spawn } from 'child_process';

export interface ShellResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

/**
 * Execute a shell command and return the result.
 */
export function execCommand(
  command: string,
  options: {
    cwd?: string;
    timeout?: number;
    signal?: AbortSignal;
    maxBuffer?: number;
  } = {},
): Promise<ShellResult> {
  const { cwd, timeout = 120_000, signal, maxBuffer = 10 * 1024 * 1024 } = options;

  return new Promise((resolve, reject) => {
    const shell = process.platform === 'win32' ? 'cmd.exe' : '/bin/bash';
    const shellArgs = process.platform === 'win32' ? ['/c', command] : ['-c', command];

    const child = execFile(shell, shellArgs, {
      cwd,
      timeout,
      maxBuffer,
      signal,
      env: { ...process.env },
    }, (error, stdout, stderr) => {
      if (error && 'killed' in error && error.killed) {
        resolve({ stdout: String(stdout), stderr: `Command timed out after ${timeout}ms`, exitCode: 124 });
        return;
      }
      resolve({
        stdout: String(stdout),
        stderr: String(stderr),
        exitCode: error ? (error as NodeJS.ErrnoException & { code?: number }).code ?? 1 : 0,
      });
    });

    signal?.addEventListener('abort', () => {
      child.kill('SIGTERM');
    }, { once: true });
  });
}

/**
 * Execute a shell command with streaming output.
 */
export function execCommandStreaming(
  command: string,
  options: {
    cwd?: string;
    timeout?: number;
    signal?: AbortSignal;
    onStdout?: (data: string) => void;
    onStderr?: (data: string) => void;
  } = {},
): Promise<ShellResult> {
  const { cwd, timeout = 120_000, signal, onStdout, onStderr } = options;

  return new Promise((resolve, reject) => {
    const shell = process.platform === 'win32' ? 'cmd.exe' : '/bin/bash';
    const shellArgs = process.platform === 'win32' ? ['/c', command] : ['-c', command];

    const child = spawn(shell, shellArgs, {
      cwd,
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, timeout);

    child.stdout?.on('data', (data: Buffer) => {
      const text = data.toString();
      stdout += text;
      onStdout?.(text);
    });

    child.stderr?.on('data', (data: Buffer) => {
      const text = data.toString();
      stderr += text;
      onStderr?.(text);
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (timedOut) {
        resolve({ stdout, stderr: `Command timed out after ${timeout}ms`, exitCode: 124 });
      } else {
        resolve({ stdout, stderr, exitCode: code ?? 0 });
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      child.kill('SIGTERM');
    }, { once: true });
  });
}
