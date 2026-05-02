---
name: warm-up
description: Load all project context (IDEA.md, DECISIONS.md, operational guides, git history, source tree, RPC contract) into the session so Claude is ready to work on this codebase. Use at the start of a session before asking implementation questions.
disable-model-invocation: true
allowed-tools:
  - Bash(find *)
  - Bash(git log *)
  - Read
---

Load the full project context for this Effie session. Complete every step below, then summarize and wait.

## 1. Agent context (product, decisions, guides)

Read every file in `agents/`:

```!
find agents -type f -name "*.md" 2>/dev/null
```

## 2. Recent git history

```!
git log --oneline -30
```

## 3. Source tree map

```!
find ./src -type f \( -name "*.tsx" -o -name "*.ts" -o -name "*.md" -o -name "*.hbs" \) | sort
```

## 4. RPC contract & dependencies

Read these files:

- `src/shared/rpc.ts`
- `package.json`

## After completing all steps

Summarize what you absorbed in 4-6 bullet points covering: project purpose, tech stack, architecture shape, and current state from git. Then say you are ready for the user's question. Do NOT start any implementation work.
