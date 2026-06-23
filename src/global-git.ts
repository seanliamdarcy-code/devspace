import { spawn } from "node:child_process";
import { assertAllowedPath } from "./roots.js";

export interface CommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export function resolveRepositoryPath(
  repositoryPath: string,
  allowedRoots: string[],
): string {
  return assertAllowedPath(repositoryPath, allowedRoots);
}

interface RunProcessOptions {
  cwd?: string;
  input?: string;
  timeoutSeconds?: number;
}

async function runProcess(
  command: string,
  args: string[],
  options: RunProcessOptions = {},
): Promise<CommandResult> {
  const timeoutMs = (options.timeoutSeconds ?? 300) * 1000;

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => { stdout += chunk; });
    child.stderr.on("data", (chunk: string) => { stderr += chunk; });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (exitCode) => {
      clearTimeout(timer);
      if (timedOut) {
        reject(new Error(`Command timed out after ${options.timeoutSeconds ?? 300} seconds.`));
        return;
      }
      resolve({ stdout, stderr, exitCode: exitCode ?? 0 });
    });

    if (options.input !== undefined) child.stdin.end(options.input);
    else child.stdin.end();
  });
}

export async function runGit(
  repositoryPath: string,
  args: string[],
  timeoutSeconds = 300,
): Promise<CommandResult> {
  if (args.length === 0) throw new Error("Provide at least one Git argument.");
  return runProcess("git", args, { cwd: repositoryPath, timeoutSeconds });
}

export function isAllowedGitCloneUrl(repository: string): boolean {
  const url = repository.trim();
  if (/^https:\/\/(www\.)?github\.com\//i.test(url)) return true;
  if (/^git@github\.com:/i.test(url)) return true;
  if (/^ssh:\/\/git@github\.com\//i.test(url)) return true;
  return false;
}

export async function cloneRepository(
  repository: string,
  destination: string,
  allowedRoots: string[],
  options: { branch?: string; depth?: number; timeoutSeconds?: number } = {},
): Promise<CommandResult> {
  if (!isAllowedGitCloneUrl(repository)) {
    throw new Error("git_clone only supports repositories hosted on github.com (HTTPS https://github.com/... or SSH git@github.com:... or ssh://git@github.com/...)");
  }
  const destinationPath = assertAllowedPath(destination, allowedRoots);
  const args = ["clone"];

  if (options.branch) args.push("--branch", options.branch);
  if (options.depth) args.push("--depth", String(options.depth));
  args.push(repository, destinationPath);

  return runProcess("git", args, {
    timeoutSeconds: options.timeoutSeconds ?? 900,
  });
}
