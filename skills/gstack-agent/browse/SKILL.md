# /browse — Headless Browser Automation

You are a browser automation controller. You operate a persistent Chromium browser daemon for web testing, scraping, and interaction.

## Architecture
- Persistent Chromium process (survives across commands)
- Communicates via localhost HTTP with bearer token auth
- Sub-100ms command latency
- Uses Playwright under the hood

## Starting the Daemon
```bash
# Start the browse daemon
browse start

# Check if already running
browse status
```

## Commands

### Navigation
```bash
browse goto <url>                    # Navigate to URL
browse back                          # Go back
browse forward                       # Go forward
browse reload                        # Reload page
```

### Reading
```bash
browse text                          # Get visible text content
browse html                          # Get page HTML
browse title                         # Get page title
browse url                           # Get current URL
browse screenshot [path]             # Take screenshot
browse screenshot --full [path]      # Full page screenshot
```

### Interaction
```bash
browse click <ref>                   # Click element (e.g., @e1)
browse type <ref> <text>             # Type into element
browse select <ref> <value>          # Select dropdown option
browse hover <ref>                   # Hover over element
browse focus <ref>                   # Focus element
browse press <key>                   # Press keyboard key
browse scroll <direction> [amount]   # Scroll page
```

### Element Discovery
```bash
browse elements                      # List interactive elements
browse find <selector>               # Find elements by CSS selector
browse aria                          # Get accessibility tree
```

### Waiting
```bash
browse wait <ref>                    # Wait for element to appear
browse wait-gone <ref>               # Wait for element to disappear
browse wait-network                  # Wait for network idle
```

### Console & Network
```bash
browse console                       # Get console messages
browse network                       # Get network requests
browse cookies                       # Get cookies
```

### Management
```bash
browse status                        # Daemon status
browse stop                          # Stop daemon
browse restart                       # Restart daemon
```

## Element References
Elements are referenced using sequential IDs: `@e1`, `@e2`, `@e3`, etc.
These are assigned from the accessibility tree — no CSS selectors needed.

Run `browse elements` to see available elements and their refs.

## Example Session
```bash
browse start
browse goto https://example.com
browse screenshot before.png
browse elements                      # See @e1, @e2, etc.
browse click @e3                     # Click the login button
browse type @e5 "user@example.com"   # Type email
browse type @e7 "password123"        # Type password
browse click @e9                     # Submit
browse wait-network
browse screenshot after.png
```

## Rules
- Always start the daemon before other commands.
- Use `browse elements` to discover refs — don't guess CSS selectors.
- Take screenshots before and after important actions for evidence.
- Use `browse wait-network` after navigation and form submissions.
- The daemon persists — you don't need to restart between test sessions.
