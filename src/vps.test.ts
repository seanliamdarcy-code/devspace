import assert from "node:assert/strict";
import { resolveVpsTarget, sshArgs, applyWorkingDirectory, type VpsTarget } from "./vps.js";

const targets: Record<string, VpsTarget> = {
  prod: { host: "203.0.113.5", user: "ops", port: 22, strictHostKeyChecking: "yes", workingDirectory: "/opt/app" },
  lab: { host: "10.0.0.9", user: "root", port: 2222, strictHostKeyChecking: "accept-new" },
};

assert.equal(resolveVpsTarget("prod", targets).user, "ops");
assert.throws(() => resolveVpsTarget("nope", targets), /Unknown VPS target/);

const args = sshArgs(resolveVpsTarget("prod", targets));
assert.ok(args.includes("-i") === false); // no identity in this test target

assert.equal(applyWorkingDirectory(resolveVpsTarget("prod", targets), "ls"), "cd -- '/opt/app' && ls");
assert.equal(applyWorkingDirectory(resolveVpsTarget("lab", targets), "uptime"), "uptime");

const quotedDirectoryTarget: VpsTarget = {
  host: "203.0.113.6",
  user: "ops",
  port: 22,
  strictHostKeyChecking: "yes",
  workingDirectory: "/srv/team's app",
};
assert.equal(
  applyWorkingDirectory(quotedDirectoryTarget, "pwd"),
  "cd -- '/srv/team'\"'\"'s app' && pwd",
);

console.log("vps.test.ts passed");
