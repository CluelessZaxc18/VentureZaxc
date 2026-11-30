# Session N — <one-line title>

**Date:** YYYY-MM-DD
**Commit before / after:** `<sha>` → `<sha>` (or "no commits")
**Starting state:** <clean tree / what was uncommitted>

## Goal

One or two sentences: what the user asked for and why.

## Requests (verbatim, trimmed)

> "the user's own wording, shortened, no paraphrasing of intent"

## What changed

- `path/file.ts` — what and why (one line each; skip files only read)
- Config / assets / build outputs, including regenerated artifacts

## Decisions (and why)

- Chose X over Y because Z. Include the rejected option when it looks tempting later.

## Verification

- `npm run build` — passed (CSS `…`, JS `…`)
- What was actually observed vs. only compiled; list anything untested (phone, deploy, browser).

## Open issues / next

- Remaining risks or follow-ups, each one line.

## Notes

Anything a future agent should know that is not already in `HANDOFF.md` (gotchas, dead ends, traps).

---

### Prompt that produces this file

> Read `HANDOFF.md`, then write this session's log to `AI Sessions md/Session N.md` using
> `AI Sessions md/TEMPLATE.md`. Keep it under ~120 lines: goal, verbatim requests, files changed,
> decisions with reasons, what you actually verified, open issues. Do not paste tool output or the
> transcript. Then append one line per decision to `AI Sessions md/journal.jsonl` and update the table
> in `AI Sessions md/index.md`.
