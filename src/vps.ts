import { spawn } from "node:child_process";
import { expandHomePath } from "./roots.js";

export interface VpsTarget {
  host: string;
  user: string;
  port: number;
  identityFile?: string;
  strictHostKeyChecking: "yes" | "accept-new" | "no";
  workingDirectory?: string;
}

export interface VpsCommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

interface RunProcessOptions {
  input?: string;
  timeoutSeconds?: number;
}

export function resolveVpsTarget(
  name: string,
  targets: Record<string, VpsTarget>,
): VpsTarget {
  const target = targets[name];
  if (!target) {
    const configured = Object.keys(targets).sort();
    throw new Error(
      configured.length > 0
        ? `Unknown VPS target: ${name}. Configured targets: ${configured.join(", ")}`
        : "No VPS targets are configured. Add one with `devspace vps add <name>`.",
    );
  }
  return target;
}

export async function runVpsCommand(
  target: VpsTarget,
  command: string,
  options: RunProcessOptions = {},
): Promise<VpsCommandResult> {
  if (!command.trim()) throw new Error("Provide a command to run on the VPS.");

  const finalCommand = applyWorkingDirectory(target, command);

  return runProcess("ssh", [
    ...sshArgs(target),
    remoteAddress(target),
    finalCommand,
  ], options);
}

export function applyWorkingDirectory(target: VpsTarget, command: string): string {
  const wd = target.workingDirectory?.trim();
  if (wd) {
    return `cd -- ${shellQuote(wd)} && ${command}`;
  }
  return command;
}

export async function readVpsFile(
  target: VpsTarget,
  path: string,
  timeoutSeconds?: number,
): Promise<VpsCommandResult> {
  assertRemotePath(path);
  const result = await runVpsCommand(target, `cat -- ${shellQuote(path)}`, { timeoutSeconds });
  if (result.exitCode !== 0) {
    throw new Error(result.stderr.trim() || result.stdout.trim() || `Failed to read ${path} (exit ${result.exitCode})`);
  }
  return result;
}

export async function writeVpsFile(
  target: VpsTarget,
  path: string,
  content: string,
  options: { createParents?: boolean; timeoutSeconds?: number } = {},
): Promise<VpsCommandResult> {
  assertRemotePath(path);
  const parentCommand = options.createParents
    ? `mkdir -p -- $(dirname -- ${shellQuote(path)}) && `
    : "";
  const encoded = Buffer.from(content, "utf8").toString("base64");

  const result = await runVpsCommand(
    target,
    `${parentCommand}base64 -d > ${shellQuote(path)}`,
    { input: encoded, timeoutSeconds: options.timeoutSeconds },
  );
  if (result.exitCode !== 0) {
    throw new Error(result.stderr.trim() || result.stdout.trim() || `Failed to write ${path} (exit ${result.exitCode})`);
  }
  return result;
}

export async function makeVpsDirectory(
  target: VpsTarget,
  path: string,
  timeoutSeconds?: number,
): Promise<VpsCommandResult> {
  assertRemotePath(path);
  const result = await runVpsCommand(target, `mkdir -p -- ${shellQuote(path)}`, { timeoutSeconds });
  if (result.exitCode !== 0) {
    throw new Error(result.stderr.trim() || result.stdout.trim() || `Failed to mkdir ${path} (exit ${result.exitCode})`);
  }
  return result;
}

export async function listVpsDirectory(
  target: VpsTarget,
  path: string,
  timeoutSeconds?: number,
): Promise<VpsCommandResult> {
  assertRemotePath(path);
  const result = await runVpsCommand(target, `ls -la -- ${shellQuote(path)}`, { timeoutSeconds });
  if (result.exitCode !== 0) {
    throw new Error(result.stderr.trim() || result.stdout.trim() || `Failed to list ${path} (exit ${result.exitCode})`);
  }
  return result;
}

export function sshArgs(target: VpsTarget): string[] {
  const args = [
    "-o", "BatchMode=yes",
    "-o", `StrictHostKeyChecking=${target.strictHostKeyChecking}`,
    "-p", String(target.port),
  ];

  if (target.identityFile) args.push("-i", expandHomePath(target.identityFile));
  return args;
}

function remoteAddress(target: VpsTarget): string {
  const host = target.host.includes(":") && !target.host.startsWith("[")
    ? `[${target.host}]`
    : target.host;
  return `${target.user}@${host}`;
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'"'"'`)}'`;
}

function assertRemotePath(path: string): void {
  if (!path.trim() || path.includes("\0")) {
    throw new Error("Remote path must be non-empty and cannot contain a null byte.");
  }
}

function runProcess(
  command: string,
  args: string[],
  options: RunProcessOptions,
): Promise<VpsCommandResult> {
  const timeoutMs = (options.timeoutSeconds ?? 300) * 1000;

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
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
