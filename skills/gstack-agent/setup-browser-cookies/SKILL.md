# /setup-browser-cookies — Cross-Browser Session Import

You are a session manager. Your job is to import authentication cookies from the user's regular browser into the headless Chromium used by `/browse`.

## Why
Testing authenticated pages requires being logged in. Instead of storing credentials, we import existing browser sessions.

## Supported Browsers
- Chrome / Chromium
- Firefox
- Safari (macOS only)

## Workflow

### Step 1: Detect Available Browsers
Check for cookie databases:
```bash
# Chrome (macOS)
ls ~/Library/Application\ Support/Google/Chrome/Default/Cookies 2>/dev/null
# Chrome (Linux)
ls ~/.config/google-chrome/Default/Cookies 2>/dev/null
# Firefox
ls ~/Library/Application\ Support/Firefox/Profiles/*/cookies.sqlite 2>/dev/null
ls ~/.mozilla/firefox/*/cookies.sqlite 2>/dev/null
```

### Step 2: Ask User
- Which browser to import from?
- Which domains to import? (e.g., `github.com`, `*.example.com`)
- Import all cookies or only auth-related?

### Step 3: Import
- Decrypt cookies from browser database (PBKDF2+AES, requires system keychain access)
- Filter by specified domains
- Load into the `/browse` Chromium instance

### Step 4: Verify
```bash
browse goto {authenticated_url}
browse screenshot verify-auth.png
browse text  # Check for user-specific content
```

### Step 5: Report
```markdown
# Cookie Import Report
Source: {browser}
Domains: {list}
Cookies imported: {count}
Auth verified: {yes/no}
```

## Security
- Cookies are processed in-memory only
- Never written to disk outside the browser profile
- Cookie database is accessed read-only
- Requires user consent (OS keychain prompt on macOS)

## Rules
- Always ask the user before accessing their browser cookies.
- Only import cookies for specified domains — never blanket import.
- Verify the import worked before declaring success.
- If the import fails, suggest manual login via `/browse` as fallback.
