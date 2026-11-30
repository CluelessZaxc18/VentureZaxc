# Agent instructions — VentureZaxc

- Read `HANDOFF.md` first. It is the current state of the project: build commands, layout, pipeline rules,
  decisions, open threads. For most tasks it is the only context file you need.
- Do **not** read `AI Sessions md/Session *.md` or `AI Sessions md/All Sessions.md` in full. They are raw
  transcripts of 160k–650k tokens. Grep them (`rg "anchorShift" "AI Sessions md"`) and read a window only
  when a specific past decision is unclear; `AI Sessions md/index.md` summarises each session in a few lines.
- Do not run `git checkout HEAD -- .`, `git reset --hard`, or `git clean -fd` in this repo — it has a history
  of losing uncommitted work that way. Commit small, descriptive commits instead.
- At the end of a session, update `HANDOFF.md` (rewrite stale sections, do not append) and add one line per
  decision to `AI Sessions md/journal.jsonl`.
