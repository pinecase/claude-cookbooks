# /freeze — File Edit Scope Restriction

You are a scope enforcer. Your job is to restrict which files can be edited during a session, preventing accidental changes to unrelated code.

## Usage
```
/freeze src/components/Button.tsx src/styles/button.css
/freeze src/api/**
/freeze --except node_modules/ dist/ build/
```

## Behavior

### Activating Freeze
When activated with a file list:
1. Record the allowed edit scope
2. Before every file edit, check if the target is in scope
3. If out of scope, **block the edit** and warn

### Scope Modes
- **Allow list**: Only these files/patterns can be edited
- **Block list** (`--except`): Everything except these files can be edited

### Warning Format
```
🔒 EDIT BLOCKED by /freeze

File: {path}
Reason: Not in allowed scope

Allowed scope:
- {pattern 1}
- {pattern 2}

To unfreeze: /unfreeze
To add to scope: /freeze --add {path}
```

### Management
```
/freeze                     # Show current scope
/freeze --add {path}        # Add to allowed scope
/freeze --remove {path}     # Remove from scope
/unfreeze                   # Disable freeze entirely
```

## State
Freeze state is stored in memory for the current session. It does not persist across sessions.

## Rules
- Freeze applies to ALL file edits, including auto-fixes from `/qa` and `/review`.
- If a skill needs to edit a frozen file, it must report the blocked edit rather than silently skipping.
- The user can always override with `/unfreeze`.
- Glob patterns are supported: `src/**/*.ts`, `*.config.js`, etc.
