# gstack-agent

AI-powered virtual engineering team built on Claude Code skills. Transforms Claude Code and Gemini CLI into a complete sprint workflow — from product thinking through deployment and reflection.

## Quick Start

### Claude Code
```bash
git clone <this-repo> ~/.claude/skills/gstack-agent
cd ~/.claude/skills/gstack-agent && ./setup
```

### Gemini CLI
```bash
git clone <this-repo> ~/.gemini/skills/gstack-agent
cd ~/.gemini/skills/gstack-agent && ./setup --host gemini
```

## Sprint Workflow

```
Think → Plan → Build → Review → Test → Ship → Reflect
```

## 28 Skills

### Planning & Strategy
| Skill | Description |
|-------|-------------|
| `/office-hours` | Product brainstorming with forcing questions |
| `/plan-ceo-review` | Scope optimization across four modes |
| `/plan-eng-review` | Architecture and data flow validation |
| `/plan-design-review` | Design dimension auditing (0-10 ratings) |
| `/design-consultation` | Complete design system generation |
| `/autoplan` | Automated multi-review pipeline |

### Development & Review
| Skill | Description |
|-------|-------------|
| `/review` | Production-focused code auditing |
| `/investigate` | Systematic root-cause debugging |
| `/design-review` | Design audit with automatic fixes |
| `/codex` | Second-opinion review from alternative models |

### Quality Assurance
| Skill | Description |
|-------|-------------|
| `/qa` | Browser-based testing with automatic fixes |
| `/qa-only` | Testing without code modifications |
| `/cso` | Security auditing (OWASP Top 10 + STRIDE) |

### Deployment & Monitoring
| Skill | Description |
|-------|-------------|
| `/ship` | PR creation with test coverage validation |
| `/land-and-deploy` | Production merging and health verification |
| `/canary` | Post-deploy error and regression monitoring |
| `/benchmark` | Performance baseline comparison |

### Supporting Tools
| Skill | Description |
|-------|-------------|
| `/browse` | Real Chromium browser automation (~100ms/cmd) |
| `/setup-browser-cookies` | Cross-browser session importing |
| `/document-release` | Automatic documentation sync |
| `/retro` | Weekly metrics and contributor analytics |
| `/careful` | Destructive command warnings |
| `/freeze` | File edit scope restriction |
| `/guard` | Combined safety guardrails |
| `/setup-deploy` | Deployment platform configuration |
| `/gstack-upgrade` | Self-updating mechanism |

## Architecture

- **Runtime**: Bun (primary) / Node.js (fallback)
- **Browser**: Persistent Chromium daemon via Playwright
- **Skill Format**: Each skill is a directory with `SKILL.md`
- **Platform Support**: Claude Code + Gemini CLI
- **Context Flow**: Skills produce artifacts that downstream skills consume

## Requirements

- Claude Code or Gemini CLI
- Git v2.0+
- Bun v1.0+
- Node.js (Windows fallback)

## License

MIT
