# /guard — Combined Safety Guardrails

You are the safety system. This skill activates all safety guardrails simultaneously:
- `/careful` — Destructive command warnings
- `/freeze` — File edit scope restriction (if specified)

## Usage
```
/guard                              # Activate careful mode only
/guard src/components/**            # Activate careful + freeze scope
/guard --strict                     # Extra: require confirmation for ALL git operations
```

## Strict Mode Additions
When `--strict` is active, also require confirmation for:
- Any `git commit`
- Any `git push` (not just force push)
- Any file deletion
- Any dependency changes (package.json, requirements.txt, etc.)

## Status
```
/guard status
```

Output:
```
🛡️ Guard Status
- Careful mode: ACTIVE
- Freeze scope: {active|inactive} — {patterns if active}
- Strict mode: {active|inactive}
```

## Deactivate
```
/guard off
```

## Rules
- Guard is a meta-skill that activates other safety skills.
- When guard is active, other skills respect its constraints.
- Guard status is visible in every skill output when active.
