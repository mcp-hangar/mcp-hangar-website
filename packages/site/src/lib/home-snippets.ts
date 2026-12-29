/**
 * The homepage's "Govern who calls what" snippet, kept outside the component so
 * a test can parse it.
 *
 * Patterns are matched with `fnmatch` against the upstream server's own tool
 * name -- `get_issue`, not `github.get_issue`. The server is already named by
 * the key the block sits under, and core never strips or adds a prefix, so a
 * qualified pattern matches nothing and hides every tool. This snippet shipped
 * that way once; `src/__tests__/home-snippets.test.ts` keeps it from coming back.
 *
 * `create_issue` is not on the allow list and does not need to be:
 * `approval_list` outranks `allow_list`, so a tool on it stays visible and is
 * held for a human (reference/configuration, "Holding a tool for a human").
 */
export const TOOL_ACCESS_SNIPPET = `mcp_servers:
  github:
    mode: subprocess
    command: ["python", "github_server.py"]
    tools:
      allow_list: ["get_*", "list_*"]
      approval_list: ["create_issue"]`;

/**
 * The release the quickstart was walked with for the hero's panel and for
 * INIT_CONFIG. Its own constant, not core.json's tag: regenerating core.json
 * does not repeat this run, so it must not re-date it.
 */
export const QUICKSTART_RUN_TAG = "v2.43.0";

/**
 * What `init` wrote for the quickstart's demo server in that run, in a clean
 * container. Paths and the digest are shortened; `auth`, `event_store` and
 * `logging` are left out.
 */
export const INIT_CONFIG = `mcp_servers:
  demo:
    mode: subprocess
    command: [~/.mcp-hangar/venv/bin/python]
    args: [~/project/.../rugpull/server.py]
    tool_projection:
      pins:
        echo: 9dfbdb2b090ed07a9b41c227...
      flat: [echo]   # tools your client is served
tool_access:
  mode: front_door`;
