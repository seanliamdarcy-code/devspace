# Global Git and VPS Services

These tools are available directly on the MCP server without needing `open_workspace`.

## Git
- git_run: arbitrary git inside allowed root (status/pull/push/commit etc)
- git_clone: github.com only

## VPS
Configure with `devspace vps add <name>`. Targets in ~/.devspace/config.json.

`vps_exec` runs raw commands. All VPS commands auto-apply `cd -- <workingDirectory> &&` when configured on the target.

Never stores or reads private key *contents*.

See README for examples and `devspace vps --help`.
