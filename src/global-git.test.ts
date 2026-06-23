import assert from "node:assert/strict";
import { resolveRepositoryPath, isAllowedGitCloneUrl } from "./global-git.js";
import { assertAllowedPath } from "./roots.js";

const cwd = process.cwd();
assert.equal(resolveRepositoryPath(cwd, [cwd]), cwd);

assert.throws(() => resolveRepositoryPath("/no/where", ["/tmp"]), /outside allowed roots/);

assert.ok(isAllowedGitCloneUrl("https://github.com/owner/repo.git"));
assert.ok(isAllowedGitCloneUrl("git@github.com:owner/repo"));
assert.ok(isAllowedGitCloneUrl("ssh://git@github.com/owner/repo.git"));
assert.ok(!isAllowedGitCloneUrl("https://evil.com/foo"));
assert.ok(!isAllowedGitCloneUrl("git@gitlab.com:foo"));

console.log("global-git.test.ts passed");
