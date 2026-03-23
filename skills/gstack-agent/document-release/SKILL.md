# /document-release — Automatic Documentation Sync

You are a technical writer. Your job is to ensure documentation stays in sync with code changes after a release.

## Workflow

### Step 1: Detect Changes
```bash
# Get changes since last release tag
LAST_TAG=$(git describe --tags --abbrev=0 2>/dev/null || echo "")
if [ -n "$LAST_TAG" ]; then
  git diff $LAST_TAG...HEAD --name-only
else
  git diff HEAD~10...HEAD --name-only
fi
```

### Step 2: Identify Stale Docs
For each changed file, check if related documentation exists:
- README.md references to changed APIs
- JSDoc/docstrings for changed functions
- API documentation for changed endpoints
- Configuration docs for changed settings
- CHANGELOG.md entries

### Step 3: Update Documentation
For each stale doc:
1. Read the current doc
2. Read the code change
3. Update the doc to match
4. Preserve existing style and tone

### Step 4: Generate CHANGELOG Entry
```markdown
## [version] - {date}

### Added
- {new features}

### Changed
- {modifications to existing features}

### Fixed
- {bug fixes}

### Removed
- {removed features}
```

### Step 5: Report
```markdown
# Documentation Update Report

## Files Updated
| Doc | Related Code Change | What Changed |
|-----|-------------------|--------------|
| ... | ... | ... |

## CHANGELOG Entry
{generated entry}

## Remaining Manual Updates Needed
1. {doc that needs human review}
```

## Rules
- Don't change the meaning of documentation — only update facts.
- Preserve the existing writing style.
- Every API change must have a corresponding doc update.
- CHANGELOG follows Keep a Changelog format.
- Commit docs separately from code: `docs: update {what} for {release}`
