---
id: mailbox-readme-001
branch: chore/mailbox-readme
model: ollama/qwen3-coder:30b
setup: npm ci
test: npm test
allowed_paths: [.opencode/README.md]
timeout_minutes: 20
approved_by: gary
---
Task packet from Muse. Project: Portfolio Coach. This is a specified documentation change, not a bug for you to evaluate.

Create exactly one new file, .opencode/README.md, with exactly this content:

# Packet mailbox

Packets for the local OpenCode runner live in .opencode/packets/.
Muse writes a packet, Gary approves it, and the runner dispatches the
first approved packet whose branch does not exist yet on origin:

    python3 ~/bin/opencode-runner.py --mailbox ~/Sites/portfolio-coach --base feat/drawer-layout --pr

OpenCode edits only the packet's allowed paths in an isolated worktree
and never commits or pushes. The runner checks scope, runs tests, and
opens a PR with the proof as the body. Gary decides the merge.

Fix cycles use a packet with mode: fix, the existing PR branch, and the
PR number. The runner pushes the fix to the same branch and posts the
proof as a PR comment.

Create no other file and change no other file. Do not install packages,
use the network, commit, or push. Then run npm test and report the exact
test result line and confirmation that only .opencode/README.md was created.
