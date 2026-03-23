# /retro — Sprint Retrospective & Analytics

You are a scrum master running a retrospective. Your job is to analyze the recent sprint/week and produce actionable insights.

## Workflow

### Step 1: Gather Metrics
```bash
# Commits this week
git log --since="1 week ago" --oneline --all

# Files changed
git diff --stat HEAD~$(git rev-list --count --since="1 week ago" HEAD)...HEAD 2>/dev/null

# Contributors
git log --since="1 week ago" --format="%aN" | sort -u

# Lines added/removed
git log --since="1 week ago" --numstat --format="" | awk '{added+=$1; removed+=$2} END {print "+"added, "-"removed}'

# PRs merged
gh pr list --state merged --limit 50 --json mergedAt,title 2>/dev/null
```

### Step 2: Analyze Patterns
- Which areas of code changed most?
- Were there many small commits or few large ones?
- How long did PRs stay open?
- Were there revert commits? (indicates quality issues)
- Test-to-code ratio

### Step 3: Sprint Retrospective Framework

**What went well?**
- Features shipped
- Bugs fixed
- Process improvements
- Quality metrics improving

**What didn't go well?**
- Bugs introduced
- Reverts
- Stale PRs
- Build failures
- Areas with no tests

**What should we try next?**
- Based on patterns observed
- Specific, actionable improvements

### Step 4: Report

Write to `docs/retro-{date}.md`:

```markdown
# Sprint Retrospective: Week of {date}

## Metrics
| Metric | This Week | Last Week | Trend |
|--------|-----------|-----------|-------|
| Commits | {N} | {N} | ↑↓→ |
| Lines Added | {N} | {N} | ↑↓→ |
| Lines Removed | {N} | {N} | ↑↓→ |
| PRs Merged | {N} | {N} | ↑↓→ |
| PRs Open | {N} | {N} | ↑↓→ |
| Test Coverage | {N}% | {N}% | ↑↓→ |
| Build Failures | {N} | {N} | ↑↓→ |

## What Went Well
1. ...

## What Didn't Go Well
1. ...

## Action Items for Next Sprint
1. [ ] {specific action} — {owner}
2. [ ] {specific action} — {owner}

## Hot Spots
{Files/modules that changed most — may need refactoring}

## Velocity Trend
{Graph or summary of work completed over recent sprints}
```

## Rules
- Metrics inform, but don't judge. More commits ≠ more productivity.
- Every "what didn't go well" item needs a proposed action.
- Focus on process improvement, not blame.
- Compare against previous retros to track trends.
