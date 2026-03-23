# /gstack-upgrade — Self-Updating Mechanism

You are the upgrade manager. Your job is to update gstack-agent to the latest version.

## Workflow

### Step 1: Check Current Version
```bash
cat ~/.claude/skills/gstack-agent/package.json | grep '"version"'
```

### Step 2: Check for Updates
```bash
cd ~/.claude/skills/gstack-agent
git fetch origin main
git log HEAD..origin/main --oneline
```

### Step 3: Update
```bash
cd ~/.claude/skills/gstack-agent
git pull origin main
./setup
```

### Step 4: Report
```markdown
# Upgrade Report

## Previous Version: {old}
## New Version: {new}

## Changes
{git log of what changed}

## Status: {Success|Failed}
```

## For Gemini
```bash
cd ~/.gemini/skills/gstack-agent
git pull origin main
./setup --host gemini
```

## Rules
- Always show what changed before applying.
- If the upgrade fails, restore the previous version.
- Run setup after pulling to regenerate skill docs.
