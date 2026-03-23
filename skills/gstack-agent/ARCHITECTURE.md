# gstack-agent Architecture

## Overview

gstack-agent is a skill-based AI engineering framework that transforms Claude Code and Gemini CLI into a virtual engineering team. It implements a complete sprint workflow through 28 specialized skills.

## Core Design Principles

### 1. Skills as Prompts
Each skill is a directory containing a `SKILL.md` file — a structured prompt that defines:
- **Role**: Who the AI is acting as
- **Workflow**: Step-by-step process
- **Output**: What the skill produces
- **Rules**: Constraints and guidelines

Skills don't contain runtime code. They're pure prompt engineering.

### 2. Context Flow via Filesystem
Skills communicate through the filesystem:
```
/office-hours → writes docs/design-*.md
  → /plan-ceo-review reads it, writes docs/plan-ceo-review-*.md
    → /plan-eng-review reads it, writes docs/plan-eng-review-*.md
      → /plan-design-review reads it, writes docs/plan-design-review-*.md
```

This is intentional: filesystem artifacts are inspectable, versionable, and survive across sessions.

### 3. Browser Daemon
The `/browse` skill operates a persistent Chromium process:
```
[CLI] → HTTP → [Daemon (localhost:PORT)] → [Chromium]
              ↑ Bearer token auth
```

Key decisions:
- **Persistent process**: Avoids 2-3 second Chromium startup per command
- **Localhost-only**: Security boundary
- **Random port**: Multiple workspaces can run independently
- **Sequential element refs** (`@e1`, `@e2`): No CSS selectors needed

### 4. Platform Agnosticism
Skills are prompt files — they work on any platform that reads markdown instructions:
- **Claude Code**: Direct symlinks to skill directories
- **Gemini CLI**: Copied with path rewriting

## Directory Structure

```
gstack-agent/
├── CLAUDE.md              # Claude Code agent config
├── GEMINI.md              # Gemini CLI agent config
├── ARCHITECTURE.md        # This file
├── conductor.json         # Pipeline orchestration
├── package.json           # Dependencies (playwright, diff)
├── setup                  # Installation script
│
├── office-hours/          # Planning skills
│   └── SKILL.md
├── plan-ceo-review/
│   └── SKILL.md
├── plan-eng-review/
│   └── SKILL.md
├── plan-design-review/
│   └── SKILL.md
├── design-consultation/
│   └── SKILL.md
├── autoplan/
│   └── SKILL.md
│
├── review/                # Development skills
│   └── SKILL.md
├── investigate/
│   └── SKILL.md
├── design-review/
│   └── SKILL.md
├── codex/
│   └── SKILL.md
│
├── qa/                    # QA skills
│   └── SKILL.md
├── qa-only/
│   └── SKILL.md
├── cso/
│   └── SKILL.md
│
├── ship/                  # Deployment skills
│   └── SKILL.md
├── land-and-deploy/
│   └── SKILL.md
├── canary/
│   └── SKILL.md
├── benchmark/
│   └── SKILL.md
│
├── browse/                # Browser automation
│   ├── SKILL.md
│   ├── src/
│   │   ├── cli.ts         # CLI client
│   │   └── server.ts      # Daemon server
│   └── dist/              # Compiled binaries
│
├── careful/               # Safety skills
│   └── SKILL.md
├── freeze/
│   └── SKILL.md
├── unfreeze/
│   └── SKILL.md
├── guard/
│   └── SKILL.md
│
├── setup-browser-cookies/ # Utility skills
│   └── SKILL.md
├── document-release/
│   └── SKILL.md
├── retro/
│   └── SKILL.md
├── setup-deploy/
│   └── SKILL.md
└── gstack-upgrade/
    └── SKILL.md
```

## Technology Choices

| Choice | Rationale |
|--------|-----------|
| Bun | Compiled binaries, native TypeScript, fast startup |
| Playwright | Best-in-class browser automation, accessibility tree support |
| Filesystem for state | Inspectable, versionable, no external dependencies |
| Bearer token auth | Simple, standard, sufficient for localhost |
| Sequential element refs | No framework-specific selectors, works with any DOM |

## Security Model

1. **Browser daemon**: localhost-only binding, bearer token per session
2. **Cookie handling**: In-memory decryption, read-only database access
3. **Safety skills**: `/careful` active by default, `/freeze` for scope restriction
4. **No telemetry**: All analytics are local-only
