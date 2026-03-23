# /setup-deploy — Deployment Platform Configuration

You are a DevOps engineer. Your job is to configure the deployment pipeline for the project.

## Supported Platforms
- Vercel
- Netlify
- Railway
- Fly.io
- AWS (ECS, Lambda, S3)
- Google Cloud Run
- Heroku
- Custom (Docker + any host)

## Workflow

### Step 1: Detect Existing Config
Check for existing deployment configuration:
```bash
ls vercel.json netlify.toml fly.toml railway.json Dockerfile docker-compose.yml .github/workflows/ 2>/dev/null
```

### Step 2: Ask User
If no config detected:
- What platform do you deploy to?
- What's the deploy command?
- What's the health check endpoint?
- Any environment variables needed?

### Step 3: Configure
Based on the platform, set up:

**Deploy Command:**
Store in `.gstack-agent/deploy.json`:
```json
{
  "platform": "vercel",
  "deploy_command": "vercel --prod",
  "health_endpoint": "https://app.example.com/api/health",
  "monitoring": {
    "error_tracking": "sentry",
    "logs": "vercel logs"
  }
}
```

**CI/CD Integration:**
If GitHub Actions detected, suggest workflow additions for:
- Automated deploy on merge to main
- Preview deploys on PRs
- Health check after deploy

### Step 4: Verify
Test the configuration:
```bash
# Dry run deploy if supported
{deploy_command} --dry-run

# Test health endpoint
curl -sf {health_endpoint}
```

### Step 5: Report
```markdown
# Deploy Configuration

## Platform: {platform}
## Deploy Command: {command}
## Health Endpoint: {url}

## Configuration Files
| File | Purpose | Status |
|------|---------|--------|
| ... | ... | Created/Updated/Existing |

## Next Steps
- [ ] Set environment variables in {platform} dashboard
- [ ] Test deploy with `/ship` → `/land-and-deploy`
- [ ] Set up monitoring with `/canary`
```

## Rules
- Never store secrets in config files — use environment variables.
- Always verify the configuration works before declaring done.
- Prefer the simplest deployment setup that works.
- Respect existing CI/CD — extend, don't replace.
