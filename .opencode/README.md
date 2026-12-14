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