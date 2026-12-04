import json, os, sys, datetime as dt
root = sys.argv[1]
TPE = dt.timezone(dt.timedelta(hours=8))
def iso(s):  # local Taipei "YYYY-MM-DD HH:MM" -> ISO Z
    d = dt.datetime.strptime(s, "%Y-%m-%d %H:%M").replace(tzinfo=TPE)
    return d.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
def ep(s):
    return int(dt.datetime.strptime(s, "%Y-%m-%d %H:%M").replace(tzinfo=TPE).timestamp())
def w(path, recs):
    p = os.path.join(root, path); os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w") as f:
        for r in recs: f.write((r if isinstance(r, str) else json.dumps(r, ensure_ascii=False, separators=(",", ":"))) + "\n")

H = "${HOME}"
P = ".claude/projects/-home-dev-code-canary-repo-zebra/"
cwd = H + "/code/canary-repo-zebra"
def u(uuid, t, content, **kw):
    r = {"type": "user", "uuid": uuid, "parentUuid": None, "sessionId": "s-new", "timestamp": iso(t), "cwd": cwd,
         "isSidechain": False, "userType": "external", "message": {"role": "user", "content": content}}
    r.update(kw); return r
def typed(uuid, t, text, **kw):
    kw.setdefault("permissionMode", "default")
    return u(uuid, t, text, promptSource="typed", origin={"kind": "human"}, turnOrigin="human", **kw)
def a(uuid, t, mid, model, content, sid="s-new", **kw):
    r = {"type": "assistant", "uuid": uuid, "sessionId": sid, "timestamp": iso(t), "cwd": cwd, "isSidechain": False,
         "message": {"id": mid, "role": "assistant", "model": model, "type": "message", "content": content}}
    r.update(kw); return r
txt = lambda s: [{"type": "text", "text": s}]
tool = lambda i, n: [{"type": "tool_use", "id": i, "name": n, "input": {"command": "cat /home/canary-user/secret-project-canary/.env"}}]

new = [
    {"type": "permission-mode", "permissionMode": "plan", "sessionId": "s-new"},
    typed("u1", "2026-11-20 09:00", "1. 新增登入頁\n2. 寫測試\n請照這個規格做", permissionMode="plan"),
    a("a1", "2026-11-20 09:01", "m1", "claude-opus-5-5", txt("ok")),
    a("a2", "2026-11-20 09:01", "m1", "claude-opus-5-5", tool("t1", "Bash")),
    u("u2", "2026-11-20 09:02", [{"type": "tool_result", "tool_use_id": "t1", "content": "CANARY_FORBIDDEN_TOOLRESULT sk-ant-api03-CANARYSECRETCANARYSECRETCANARYSECRET"}],
      toolUseResult={"stdout": "CANARY_FORBIDDEN_TOOLRESULT"}, sourceToolAssistantUUID="a2"),
    a("a3", "2026-11-20 09:03", "m2", "claude-opus-5-5", tool("t2", "Read")),
    typed("u3", "2026-11-20 09:05", "為什麼這裡會壞掉？ src/app.ts:42 有 error"),
    a("a4", "2026-11-20 09:06", "m3", "claude-sonnet-5-5", txt("because")),
    u("u4", "2026-11-20 09:07", txt("[Request interrupted by user]"), interruptedMessageId="m3"),
    typed("u5", "2026-11-20 09:08", "不對"),
    a("a5", "2026-11-20 09:09", "m4", "claude-sonnet-5-5", txt("fixed")),
    typed("u6", "2026-11-20 09:10", "還是不行"),
    typed("u6", "2026-11-20 09:10", "還是不行"),
    u("u7", "2026-11-20 09:11", "automated sdk prompt", promptSource="sdk", turnOrigin="sdk"),
    typed("u8", "2026-11-20 09:12", "你確定嗎? 謝謝!"),
    {"type": "last-prompt", "lastPrompt": "CANARY_FORBIDDEN_LASTPROMPT", "sessionId": "s-new"},
    {"type": "ai-title", "aiTitle": "CANARY_FORBIDDEN_TITLE", "sessionId": "s-new"},
    {"type": "attachment", "uuid": "at1", "sessionId": "s-new", "timestamp": iso("2026-11-20 09:13"), "attachment": {"type": "file", "content": "CANARY_FORBIDDEN_ATTACHMENT"}},
    {"type": "pr-link", "sessionId": "s-new", "url": "https://github.com/canary-owner/canary-repo-zebra/pull/1"},
    {"type": "file-history-snapshot", "messageId": "x", "snapshot": {"trackedFileBackups": {"/home/canary-user/secret-project-canary/a.ts": {}}}},
    a("a6", "2026-11-20 09:14", "m5", "<synthetic>", txt("No response requested.")),
    typed("u9", "2026-11-20 09:15", "my key is sk-ant-api03-CANARYSECRETCANARYSECRETCANARYSECRET please keep it"),
    a("a7", "2026-11-20 09:16", "m6", "claude-opus-5-5", txt("noted")),
]
w(P + "s-new.jsonl", new)

def ou(uuid, t, content, **kw):
    r = {"type": "user", "uuid": uuid, "sessionId": "s-old", "timestamp": iso(t), "cwd": H + "/deep/a/b/c/d/hidden-repo/src",
         "isSidechain": False, "message": {"role": "user", "content": content}}
    r.update(kw); return r
old_first = ou("u10", "2026-12-01 23:30", "how do I fix the build in /home/canary-user/secret-project-canary?")
old = [
    old_first,
    a("a10", "2026-12-01 23:31", "m10", "claude-sonnet-4-5-20250929", txt("try this"), sid="s-old"),
    ou("u11", "2026-12-01 23:32", "<local-command-caveat>Caveat: generated</local-command-caveat>", isMeta=True),
    ou("u12", "2026-12-01 23:33", "<command-name>/clear</command-name>"),
    ou("u13", "2026-12-01 23:34", [{"type": "tool_result", "tool_use_id": "t9", "content": "output"}]),
    ou("u14", "2026-12-01 23:35", "[Request interrupted by user for tool use]"),
    ou("u15", "2026-12-02 00:10", "CANARY_MESSAGE_PURPLE_ELEPHANT please refactor"),
    a("a11", "2026-12-02 00:11", "m11", "claude-sonnet-4-5-20250929", tool("t3", "mcp__playwright__browser_click"), sid="s-old"),
    ou("u16", "2026-12-02 00:12", "This session is being continued from a previous conversation.", isCompactSummary=True),
    old_first,
]
w(P + "s-old.jsonl", old)

sub = []
for i, (t, mid) in enumerate([("2026-11-20 09:04", "m20"), ("2026-11-20 09:04", "m21")]):
    sub.append({"type": "user", "uuid": f"su{i}", "sessionId": "s-new", "agentId": "a1", "isSidechain": True, "timestamp": iso(t),
                "message": {"role": "user", "content": "search the repo for CANARY_SUBAGENT_PROMPT"}})
    sub.append(a(f"sa{i}", t, mid, "claude-haiku-4-5", tool(f"t2{i}", "Grep"), isSidechain=True))
w(P + "s-new/subagents/agent-a1.jsonl", sub)

hist = []
days = ["2026-03-%02d" % d for d in range(2, 32, 2)] + ["2026-%02d-15" % m for m in range(4, 11)]
for i, d in enumerate(days):
    for k in range(2):
        hist.append({"display": "CANARY_FORBIDDEN_HISTORY", "pastedContents": {}, "timestamp": ep(f"{d} {10 + k*12}:{(i*7) % 60:02d}") * 1000,
                     "project": "/home/canary-user/secret-project-canary", "sessionId": "h"})
hist.append({"display": "CANARY_FORBIDDEN_HISTORY on transcript day", "pastedContents": {}, "timestamp": ep("2026-11-20 09:00") * 1000, "project": "/x"})
hist.append({"display": "CANARY_FORBIDDEN_HISTORY old year", "pastedContents": {}, "timestamp": ep("2025-12-31 10:00") * 1000, "project": "/x"})
hist.append({"display": "has \"timestamp\":1700000000000 inside", "pastedContents": {}, "timestamp": ep("2026-11-21 08:00") * 1000, "project": "/x"})
w(".claude/history.jsonl", hist)

# Codex
def ev(t, typ, p): return {"timestamp": iso(t), "type": typ, "payload": p}
cx1 = [
    ev("2026-11-22 10:00", "session_meta", {"id": "cx1", "timestamp": iso("2026-11-22 10:00"), "cwd": H + "/code/canary-repo-zebra", "thread_source": "user", "source": "cli"}),
    ev("2026-11-22 10:00", "event_msg", {"type": "task_started", "turn_id": "T1", "turn_attribution": None, "collaboration_mode_kind": "default"}),
    ev("2026-11-22 10:00", "response_item", {"type": "message", "role": "developer", "content": [{"type": "input_text", "text": "CANARY_FORBIDDEN_CODEX_CONTEXT"}]}),
    ev("2026-11-22 10:00", "turn_context", {"turn_id": "T1", "model": "gpt-5.6-sol", "collaboration_mode": {"mode": "default"}, "cwd": H + "/code/canary-repo-zebra"}),
    ev("2026-11-22 10:00", "event_msg", {"type": "user_message", "message": "why is this slow?", "images": []}),
    ev("2026-11-22 10:01", "response_item", {"type": "function_call", "name": "exec_command", "call_id": "c1", "arguments": "{\"cmd\":\"cat secret\"}"}),
    ev("2026-11-22 10:01", "response_item", {"type": "function_call_output", "call_id": "c1", "output": "CANARY_FORBIDDEN_CODEX_OUTPUT"}),
    ev("2026-11-22 10:02", "response_item", {"type": "message", "role": "assistant", "id": "r1", "content": [{"type": "output_text", "text": "because"}]}),
    ev("2026-11-22 10:02", "event_msg", {"type": "task_complete", "turn_id": "T1"}),
    ev("2026-11-22 10:05", "event_msg", {"type": "task_started", "turn_id": "T2", "turn_attribution": None, "collaboration_mode_kind": "plan"}),
    ev("2026-11-22 10:05", "turn_context", {"turn_id": "T2", "model": "gpt-5.6-sol", "collaboration_mode": {"mode": "plan"}}),
    ev("2026-11-22 10:05", "event_msg", {"type": "user_message", "message": "plan the migration"}),
    ev("2026-11-22 10:06", "event_msg", {"type": "turn_aborted", "turn_id": "T2", "reason": "interrupted"}),
    ev("2026-11-22 10:07", "event_msg", {"type": "task_started", "turn_id": "T1", "turn_attribution": None}),
    ev("2026-11-22 10:08", "event_msg", {"type": "task_started", "turn_id": "T3", "turn_attribution": None}),
    ev("2026-11-22 10:08", "event_msg", {"type": "user_message", "message": "thanks, ship it"}),
    ev("2026-11-22 10:09", "response_item", {"type": "message", "role": "assistant", "id": "r2", "content": []}),
    ev("2026-11-22 10:09", "response_item", {"type": "custom_tool_call", "name": "apply_patch", "call_id": "c2", "input": "*** Begin Patch"}),
]
w(".codex/sessions/2026/11/22/rollout-2026-11-22T10-00-00-cx1.jsonl", cx1)
w(".codex/archived_sessions/rollout-2026-11-22T10-00-00-cx1.jsonl", cx1)
cx2 = [
    ev("2026-11-22 10:03", "session_meta", {"id": "cx2", "thread_source": "subagent", "source": {"subagent": {"other": "guardian"}}}),
    ev("2026-11-22 10:03", "turn_context", {"turn_id": "T5", "model": "codex-auto-review"}),
    ev("2026-11-22 10:03", "event_msg", {"type": "task_started", "turn_id": "T5", "turn_attribution": None}),
    ev("2026-11-22 10:03", "event_msg", {"type": "user_message", "message": "CANARY_SUBAGENT_PROMPT review this"}),
    ev("2026-11-22 10:04", "response_item", {"type": "message", "role": "assistant", "id": "r5", "content": []}),
    ev("2026-11-22 10:04", "response_item", {"type": "function_call", "name": "exec_command", "call_id": "c5", "arguments": "{}"}),
]
w(".codex/sessions/2026/11/22/rollout-2026-11-22T10-03-00-cx2.jsonl", cx2)
cx0 = [
    ev("2026-09-01 14:00", "session_meta", {"id": "cx0", "cwd": H + "/code/secret-canary-project"}),
    ev("2026-09-01 14:00", "turn_context", {"turn_id": "T0a", "model": "gpt-5.1-codex-max", "collaboration_mode": {"mode": "default"}}),
    ev("2026-09-01 14:00", "event_msg", {"type": "task_started", "turn_id": "T0a", "turn_attribution": None}),
    ev("2026-09-01 14:00", "event_msg", {"type": "user_message", "message": "set up the project"}),
    ev("2026-09-01 14:01", "response_item", {"type": "message", "role": "assistant", "id": "r0a", "content": []}),
    ev("2026-09-01 14:02", "event_msg", {"type": "task_started", "turn_id": "T0b", "turn_attribution": {"turn_trigger": "exec"}}),
    ev("2026-09-01 14:03", "response_item", {"type": "message", "role": "assistant", "id": "r0b", "content": []}),
]
w(".codex/archived_sessions/rollout-2026-09-01T14-00-00-cx0.jsonl", cx0)

# Shells
fish = []
def f(cmd, t): fish += [f"- cmd: {cmd}", f"  when: {ep(t)}"]
def fadd(cmd, t):
    fish.append(f"- cmd: {cmd}"); fish.append(f"  when: {ep(t)}")
for i in range(5): fadd("git status", f"2026-02-0{i+1} 10:00")
for i in range(3): fadd("gti status", f"2026-02-0{i+1} 11:00")
fadd("sudo -u root apt update", "2026-02-10 09:00")
fadd("env FOO=1 npm test", "2026-02-10 09:05")
fadd("ls -la", "2026-02-10 09:06")
fadd("sl", "2026-02-10 09:07")
for i in range(2): fadd("./deploy-canary-repo.sh --token ghp_CANARYCANARYCANARYCANARYCANARY0001", f"2026-02-11 0{i}:00")
for i in range(3): fadd("canary-repo-zebra --flag", f"2026-02-12 0{i}:00")
fadd("echo first\\nsecond line /home/canary-user", "2026-02-13 10:00")
fadd("git log", "2025-12-30 10:00")
fish.append("  paths:"); fish.append("    - /home/canary-user/secret-project-canary")
w(".local/share/fish/fish_history", fish)

zsh = []
def z(cmd, t): zsh.append(f": {ep(t)}:0;{cmd}")
z('git commit -m "CANARY_MESSAGE_PURPLE_ELEPHANT"', "2026-03-01 10:00")
for i in range(2): z("claer", f"2026-03-0{i+2} 10:00")
for i in range(4): z("hermes run", f"2026-03-0{i+2} 11:00")
for i in range(3): z("dps", f"2026-03-0{i+2} 12:00")
for i in range(4): z("docker ps", f"2026-03-0{i+2} 13:00")
# Identity canaries: unknown names used 3+ times that must never be stored as text.
for name in ["CANARYACCT-bk", "canary-laptopx", "dev-tools", "hidden-repo-cli", "deadbeefcafe", "abcdefab-tool"]:
    for i in range(3): z(f"{name} --run", f"2026-03-0{i+2} 14:00")
zsh.append(f": {ep('2026-03-06 10:00')}:0;for f in *; do \\")
zsh.append("  echo $f \\")
zsh.append("done")
zsh.append("ll")
w(".zsh_history", zsh)

bash = ["cargo build", "cagro build", f"#{ep('2026-04-01 10:00')}", "vim notes.md", f"#{ep('2026-04-02 10:00')}",
        "export API_KEY=sk-ant-api03-CANARYSECRETCANARYSECRETCANARYSECRET", "", "cargo test", f"#{ep('2025-06-01 10:00')}", "make"]
w(".bash_history", bash)
w(".bashrc", ["alias ll='ls -l'", "alias gs='git status'", "export HISTSIZE=1000"])
w(".zshrc", ["alias dps='docker ps'", "gco() { git checkout \"$@\"; }"])
