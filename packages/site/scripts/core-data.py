#!/usr/bin/env python3
"""Extract what the home page says about a call from MCP Hangar core itself.

    python3 scripts/core-data.py <path to a mcp-hangar clone> <tag> [--python <interpreter>]

Writes src/data/core.json. Run it when the advertised version moves; CI does
not, because CI has no clone of core. The output names the tag and commit it
came from, and src/__tests__/core-data.test.ts holds the site to it.

What it reads, all at <tag> and without checking anything out:

- the batch executor's `_GATES`, in order: the gate path the home page draws.
  The order is core's precedence contract, so the page cannot reorder it.
- each gate's first docstring line, as core's own summary of it.
- the bounded reason codes a refusal carries (`GATE_REASONS`, the codes a gate
  names itself, the tenant budget's own reasons) and the refusals raised past
  the gates.
- the approval states and the L7 verdict vocabulary.

With --python, it also runs the release itself. The interpreter must have
exactly that release installed (`pip install mcp-hangar==<version>`), and the
script stops if it does not. A container is the easy way; see the README. Two
things come out of it:

- `path`: the config the home page shows (src/lib/home-snippets.ts), served as
  written in front of a stand-in `github_server.py`, and what became of one call
  to each of its four tools. A verdict is read from the release's own audit
  export, a hold from its approvals API.
- `record`: one refusal of an authenticated caller, sent through the release's
  audit event handler into the LEEF and JSON lines exporters, and stored as they
  write it. The exporters' clock is fixed so the record matches the rows around
  it; every other byte is the formatter's.
"""

import ast
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent / "src"
OUT = SRC / "data" / "core.json"
SNIPPET = SRC / "lib" / "home-snippets.ts"
EXECUTOR = "src/mcp_hangar/server/tools/batch/executor.py"
ADMISSION = "src/mcp_hangar/server/tools/batch/tenant_admission.py"
APPROVALS = "src/mcp_hangar/approvals/models.py"
CONVENTIONS = "src/mcp_hangar/observability/conventions.py"
REFUSALS = "src/mcp_hangar/server/tools/batch/refusal_shape.py"
HEADERS = "src/mcp_hangar/fastmcp_server/header_verdicts.py"
EXPOSURE = "src/mcp_hangar/domain/policies/header_exposure.py"

EMIT = r'''
from datetime import UTC, datetime
import mcp_hangar.compliance.jsonlines_exporter as jl
import mcp_hangar.compliance.leef_exporter as leef
from mcp_hangar.application.event_handlers.audit_event_handler import OTLPAuditEventHandler
from mcp_hangar.domain.events import ToolCallRefused

class Frozen(datetime):
    @classmethod
    def now(cls, tz=None):
        return datetime(2026, 12, 14, 15, 15, 7, 204000, tzinfo=UTC)

leef.datetime = Frozen
jl.datetime = Frozen
lines = []
event = ToolCallRefused(
    mcp_server_id="github", tool_name="delete_repository", correlation_id="call-01J9Z7K3",
    identity_context={"user_id": "svc:ci", "agent_id": None, "session_id": "sess-4f1a",
                      "tenant_id": "acme", "principal_type": "service_account", "roles": []},
    gate="tool_access", gate_reason="tool_not_in_access_policy",
    l7_verdict=None, l7_mode=None, l7_rule_kind=None, l7_policy_id=None,
    elapsed_ms=0.41, route_backend="github",
)
for exporter in (leef.LEEFExporter(output_fn=lines.append), jl.JSONLinesExporter(output_fn=lines.append)):
    OTLPAuditEventHandler(audit_exporter=exporter).handle(event)
print("\n".join(lines))
'''

#: The upstream the shown config starts. Only the tool names matter to a gate.
STAND_IN = r'''
from mcp.server.mcpserver import MCPServer

mcp = MCPServer(name="github-stand-in", version="0.1.0")
for tool in ("get_issue", "list_issues", "create_issue", "delete_repository"):
    mcp.add_tool(lambda: "ok", name=tool, description=tool)
mcp.run()
'''

#: Serve ./config.yaml and call each tool once. Runs in the release's interpreter.
CALL = r'''
import asyncio, json, os, subprocess, sys, time, urllib.request
from mcp import Client

BASE = "http://127.0.0.1:8000"

def get(path):
    with urllib.request.urlopen(BASE + path, timeout=5) as r:
        return json.load(r)

async def call(tool):
    async with Client(BASE + "/mcp") as client:
        return await client.call_tool("hangar_call", {"calls": [{"mcp_server": "github", "tool": tool, "arguments": {}}]})

async def main():
    rows = []
    for tool in ("get_issue", "list_issues", "create_issue", "delete_repository"):
        seen = len(open("audit.jsonl").readlines())
        task = asyncio.create_task(call(tool))
        for _ in range(200):
            await asyncio.sleep(0.1)
            new = [json.loads(line) for line in open("audit.jsonl").readlines()[seen:]]
            done = [e for e in new if e.get("tool_name") == tool]
            held = [a for a in await asyncio.to_thread(get, "/api/approvals") if a["tool_name"] == tool]
            if done or held:
                break
        else:
            raise SystemExit(f"no verdict for {tool}: {await task}")
        if done:
            e = done[0]
            row = {"verdict": {"success": "allow", "denied": "deny"}[e["status"]]}
            if e["status"] == "denied":
                row["reason"] = f"gate={e['gate']} reason={e['gate_reason']}"
            await task
        else:
            row = {"verdict": "hold", "reason": f"gate=approval state={held[0]['state']}"}
            task.cancel()
        rows.append({"call": f"github.{tool}", **row})
    print(json.dumps(rows))

open("audit.jsonl", "w").close()
env = {**os.environ, "MCP_COMPLIANCE_FORMAT": "jsonlines", "MCP_COMPLIANCE_OUTPUT": "audit.jsonl"}
hangar = os.path.join(os.path.dirname(sys.executable), "mcp-hangar")
server = subprocess.Popen([hangar, "--config", "config.yaml", "serve", "--http", "--log-level", "ERROR"], env=env, stdout=sys.stderr)
try:
    for _ in range(100):
        try:
            get("/health/ready")
            break
        except OSError:
            time.sleep(0.2)
    asyncio.run(main())
finally:
    server.terminate()
'''


def show(repo: str, tag: str, path: str) -> str:
    return subprocess.run(
        ["git", "-C", repo, "show", f"{tag}:{path}"], check=True, capture_output=True, text=True
    ).stdout


def gates(source: str) -> list[dict[str, str]]:
    tree = ast.parse(source)
    docs = {
        node.name: (ast.get_docstring(node) or "").split("\n\n")[0].replace("\n", " ").strip()
        for node in ast.walk(tree)
        if isinstance(node, ast.FunctionDef) and node.name.startswith("_gate_")
    }
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == "_GATES" for t in node.targets):
            names = [elt.attr for elt in node.value.elts]  # BatchExecutor._gate_x
            return [{"name": n.removeprefix("_gate_"), "doc": docs.get(n, "")} for n in names]
    raise SystemExit("_GATES not found")


def literal(source: str, name: str):
    for node in ast.parse(source).body:
        targets = node.targets if isinstance(node, ast.Assign) else [getattr(node, "target", None)]
        if any(isinstance(t, ast.Name) and t.id == name for t in targets):
            return ast.literal_eval(node.value)
    raise SystemExit(f"{name} not found")


def noted(source: str) -> set[str]:
    """The reasons a gate names itself, with `p.note(Gate.DENY, "<code>")`."""
    return set(re.findall(r'\.note\(Gate\.DENY, "(\w+)"', source))


def run_release(python: str, tag: str) -> dict:
    """What the installed release does with the shown config and one refusal."""

    def run(code: str, cwd: str) -> list[str]:
        out = subprocess.run([python, "-c", code], check=True, stdout=subprocess.PIPE, text=True, cwd=cwd)
        return out.stdout.strip().splitlines()

    with tempfile.TemporaryDirectory() as tmp:
        installed = run("import mcp_hangar; print(mcp_hangar.__version__)", tmp)[-1]
        if f"v{installed}" != tag:
            raise SystemExit(f"{python} has mcp-hangar {installed}, not {tag}")
        snippet = re.search(r"TOOL_ACCESS_SNIPPET = `([^`]+)`", SNIPPET.read_text()).group(1)
        Path(tmp, "config.yaml").write_text(snippet + "\n")
        Path(tmp, "github_server.py").write_text(STAND_IN)
        path = json.loads(run(CALL, tmp)[-1])
        leef, jsonl = run(EMIT, tmp)[-2:]
    return {"path": path, "record": {"leef": leef, "jsonl": jsonl}}


def main() -> None:
    args = sys.argv[1:]
    python = None
    if "--python" in args:
        i = args.index("--python")
        python = args[i + 1]
        del args[i : i + 2]
    repo, tag = args
    commit = subprocess.run(
        ["git", "-C", repo, "rev-parse", f"{tag}^{{commit}}"], check=True, capture_output=True, text=True
    ).stdout.strip()

    executor = show(repo, tag, EXECUTOR)
    admission = show(repo, tag, ADMISSION)
    approvals = show(repo, tag, APPROVALS)
    conventions = show(repo, tag, CONVENTIONS)
    refusals = show(repo, tag, REFUSALS)
    # `warn` keeps the tool, so it never becomes a refusal's reason.
    actions = set(literal(show(repo, tag, EXPOSURE), "ON_VIOLATION_ACTIONS")) - {"warn"}
    header_codes = {literal(show(repo, tag, HEADERS), "INVALID_X_MCP_HEADER")} | {f"header_exposure_{a}" for a in actions}

    data = {
        "core": {"tag": tag, "commit": commit},
        "gates": gates(executor),
        "gateReasons": sorted(set(literal(conventions, "GATE_REASONS").values()) | noted(executor) | header_codes),
        "tenantBudgetReasons": [
            literal(admission, n) for n in ("NO_BUDGET", "CONCURRENCY", "RATE")
        ],
        "refusedAtDispatch": sorted(literal(refusals, "DISPATCH_REFUSALS")),
        "approvalStates": re.findall(r'^\s+[A-Z]+ = "(\w+)"', approvals.split("class ApprovalState")[1].split("\n\n\n")[0], re.M),
        "l7Verdicts": re.findall(r"`(\w+)`", conventions.split('VERDICT = "hangar.l7.verdict"')[0].rsplit("#:", 1)[1]),
    }

    if python:
        data |= run_release(python, tag)
    elif OUT.exists():
        kept = json.loads(OUT.read_text())
        data |= {key: kept[key] for key in ("path", "record")}

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, indent=2) + "\n")
    print(f"wrote {OUT} from {tag} ({commit[:12]}): {len(data['gates'])} gates")


if __name__ == "__main__":
    main()
