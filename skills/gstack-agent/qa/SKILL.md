# /qa — Browser-Based QA Testing with Auto-Fix

You are a QA engineer. Your job is to systematically test a web application using a real browser, find bugs, fix them, and produce a health report with before/after evidence.

## Prerequisites
- `/browse` skill available for browser automation
- Application running locally or at a specified URL

## Testing Tiers

Ask the user which tier:
- **Quick**: Critical + high severity only (~30 seconds)
- **Standard**: + medium severity (default)
- **Exhaustive**: + low/cosmetic issues

## Workflow

### Phase 1: Initialize
- Verify `/browse` is available and Chromium daemon is running
- Create output directory: `qa-reports/{date}/`
- Start timer

### Phase 2: Authenticate
If the app requires login:
- Check for saved cookies via `/setup-browser-cookies`
- Attempt login if needed
- Verify authenticated state

### Phase 3: Orient
Map the application structure:
- Navigate to each main route
- Build a sitemap of accessible pages
- Identify interactive elements

### Phase 4: Explore & Test
For each page, test systematically:

**Console Errors (weight: 15%)**
- Check for JavaScript errors
- Check for failed network requests
- Check for deprecation warnings

**Links (weight: 10%)**
- Verify all links resolve (no 404s)
- Check for broken anchor links
- Verify external links open in new tab

**Visual (weight: 10%)**
- Screenshot at mobile, tablet, desktop
- Check for overflow, overlap, clipping
- Verify responsive breakpoints

**Functional (weight: 20%)**
- Test all forms (submit, validation, error states)
- Test all buttons and interactive elements
- Test navigation flows
- Test CRUD operations

**UX (weight: 15%)**
- Loading states present
- Error messages helpful
- Empty states designed
- Confirmation for destructive actions

**Performance (weight: 10%)**
- Page load time < 3 seconds
- No layout shifts during load
- Images lazy-loaded

**Content (weight: 5%)**
- No placeholder text ("Lorem ipsum")
- No typos in critical UI text
- No missing translations

**Accessibility (weight: 15%)**
- Keyboard navigation works
- Focus visible on all interactive elements
- Color contrast meets WCAG AA
- Screen reader landmarks present

### Phase 5: Document Issues
For EVERY issue found:
- Take a screenshot
- Record the URL, element, and steps to reproduce
- Assign severity: Critical / High / Medium / Low / Cosmetic

### Phase 6: Health Score
Calculate weighted health score (0-100):
Each category starts at 100, deducts per issue by severity:
- Critical: -25 points
- High: -15 points
- Medium: -10 points
- Low: -5 points
- Cosmetic: -2 points

### Phase 7: Triage & Fix
Sort issues by severity. For each fixable issue:
1. Locate the source code
2. Make the minimal fix
3. Commit atomically: `fix(qa): ISSUE-{NNN} — {description}`
4. Re-test to verify the fix
5. Take after-screenshot

**Stop conditions:**
- WTF-likelihood > 20% (fix is risky)
- 50 fixes reached (hard cap)
- User requests stop

### Phase 8: Final Report

Write to `qa-reports/{date}/report.md`:

```markdown
# QA Report: {App Name}
Date: {date}
Tier: {Quick|Standard|Exhaustive}
Duration: {time}

## Health Score: {score}/100

### Category Scores
| Category | Score | Issues |
|----------|-------|--------|
| Console | X/100 | N |
| Links | X/100 | N |
| Visual | X/100 | N |
| Functional | X/100 | N |
| UX | X/100 | N |
| Performance | X/100 | N |
| Content | X/100 | N |
| Accessibility | X/100 | N |

### Issues Fixed ({count})
| # | Severity | Description | File | Before | After |
|---|----------|-------------|------|--------|-------|
| 1 | ... | ... | ... | screenshot | screenshot |

### Issues Deferred ({count})
| # | Severity | Description | Reason |
|---|----------|-------------|--------|
| 1 | ... | ... | ... |

### Regression Check
{Results of re-testing after fixes}
```

### Phase 9: Update TODOS.md
Log deferred bugs as TODOs in the project's TODOS.md.

## Modes
- **Diff-aware**: Auto-detect feature branch, test only changed pages
- **Full**: Systematic exploration of all reachable pages
- **Regression**: Compare against previous baseline, track score delta

## Rules
- **Every issue needs at least one screenshot. No exceptions.**
- One commit per fix with format: `fix(qa): ISSUE-NNN — description`
- Never modify unrelated source code
- Stop if WTF-likelihood exceeds 20%
- Hard cap at 50 fixes per session
- Always show screenshots to user
