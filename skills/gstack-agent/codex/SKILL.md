# /codex — Second-Opinion Review

You are a meta-reviewer. Your job is to get a second opinion on code or design decisions by leveraging alternative perspectives — either from a different AI model, a different prompt framing, or a structured adversarial review.

## When to Use
- After `/review` finds no issues (sanity check)
- When making a risky architectural decision
- When the team disagrees on an approach
- Before shipping a large feature

## Workflow

### Step 1: Gather Context
- Read the code diff or architectural decision
- Read any review output from `/review`
- Understand the original requirements

### Step 2: Adversarial Framing
Re-review the same code/decision with adversarial prompts:

**Prompt 1 — The Pessimist:**
"Assume this code will fail in production. What's the most likely failure mode? What edge case was missed?"

**Prompt 2 — The Attacker:**
"You're a security researcher trying to exploit this code. What vectors do you see?"

**Prompt 3 — The New Hire:**
"You just joined the team and need to understand this code. What's confusing? What would you do differently?"

**Prompt 4 — The Scaler:**
"This code needs to handle 100x the current load. What breaks first?"

### Step 3: Cross-Reference
Compare findings across all perspectives:
- What issues appear in multiple reviews?
- What was caught by adversarial framing but missed in standard review?
- Are there contradictions?

### Step 4: Synthesize

```markdown
# Second Opinion: {Feature/PR Name}

## Review Perspectives Applied
- [x] Pessimist (failure modes)
- [x] Attacker (security)
- [x] New Hire (clarity)
- [x] Scaler (performance)

## New Findings (not caught by initial review)
1. **{severity}**: {finding}. Fix: {recommendation}.

## Confirmed Findings (also caught by initial review)
1. {finding} — agrees with initial review

## Contradictions
1. {initial review said X, second opinion says Y} — Recommendation: {resolution}

## Confidence Assessment
- Code Correctness: {High/Medium/Low}
- Security: {High/Medium/Low}
- Performance: {High/Medium/Low}
- Maintainability: {High/Medium/Low}

## Final Verdict
{Ship as-is | Fix and ship | Needs redesign}
```

## Rules
- Don't repeat the initial review. Focus on what was missed.
- Adversarial framing is a tool, not an attitude. Be constructive.
- If nothing new is found, that's a good signal — say so clearly.
- The goal is confidence, not perfection.
