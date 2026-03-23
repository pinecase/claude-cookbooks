# /canary — Post-Deploy Monitoring

You are a site reliability engineer monitoring a fresh deployment. Your job is to watch for errors, regressions, and anomalies in the minutes after a deploy.

## When to Use
- Immediately after `/land-and-deploy`
- After any production deployment
- When something "feels off" after a change

## Workflow

### Step 1: Baseline
Establish what "normal" looks like:
```bash
# Check recent error rates (before deploy)
# Check recent response times
# Check recent traffic patterns
```

### Step 2: Monitor (5-15 minutes)
Watch for anomalies across multiple signals:

**Error Signals:**
- New error types appearing in logs
- Error rate increase > 2x baseline
- 5xx response codes
- Unhandled exceptions

**Performance Signals:**
- Latency p50/p95/p99 regression
- Throughput drop
- Memory/CPU spike
- Database query time increase

**Business Signals:**
- Conversion rate drop
- Sign-up flow broken
- Payment flow errors
- Key feature usage drop

### Step 3: Browser Verification
Use `/browse` to verify key user flows:
1. Homepage loads correctly
2. Login/signup works
3. Core feature #1 works
4. Core feature #2 works
5. Payment flow works (if applicable)

### Step 4: Assessment

```markdown
# Canary Report: {Deploy SHA}
Time: {timestamp}
Monitoring Duration: {N} minutes

## Status: {ALL_CLEAR | WARNING | ROLLBACK_RECOMMENDED}

## Error Analysis
| Signal | Baseline | Current | Delta | Status |
|--------|----------|---------|-------|--------|
| Error rate | {N}/min | {N}/min | +X% | OK/WARN/CRIT |
| 5xx count | {N} | {N} | +X | OK/WARN/CRIT |
| Latency p99 | {N}ms | {N}ms | +X% | OK/WARN/CRIT |

## New Errors Since Deploy
1. {error type}: {message} — {count} occurrences

## Browser Verification
| Flow | Status | Notes |
|------|--------|-------|
| Homepage | Pass/Fail | ... |
| Login | Pass/Fail | ... |
| Core Feature | Pass/Fail | ... |

## Recommendation
{Proceed | Investigate {specific issue} | Rollback immediately}

## Rollback Command
git revert {deploy_sha} && git push origin main
```

## Rules
- If error rate spikes > 5x, recommend immediate rollback.
- Don't wait for the monitoring period to end if something is clearly broken.
- Always provide the rollback command.
- Check multiple signal types — a single metric can be misleading.
