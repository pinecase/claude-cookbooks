# /unfreeze — Remove File Edit Restrictions

Removes all file edit restrictions set by `/freeze`.

## Usage
```
/unfreeze              # Remove all restrictions
/unfreeze src/api/**   # Remove specific pattern from freeze scope
```

## Behavior
1. Clear the freeze scope (all or specified patterns)
2. Confirm to the user what was unfrozen
3. Report current remaining scope (if partial unfreeze)

## Output
```
🔓 Freeze removed.
All files are now editable.
```

Or for partial:
```
🔓 Removed from freeze scope: src/api/**

Remaining frozen scope:
- src/components/**
```
