import * as readline from 'readline';

/**
 * Read a line of input from the user.
 */
export function readLine(prompt: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(prompt, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

/**
 * Ask a yes/no question. Returns true if the user answers yes.
 */
export async function askYesNo(question: string): Promise<boolean> {
  const answer = await readLine(`${question} (y/n) `);
  return answer.toLowerCase().startsWith('y');
}

/**
 * Create an interactive readline interface for the REPL.
 */
export function createReplInterface(): readline.Interface {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: '> ',
  });
}
