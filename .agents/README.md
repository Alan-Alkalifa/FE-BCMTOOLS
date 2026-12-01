# Agent rules, workflows and skills

Shared instructions for coding agents working on FE-BCMTOOLS: Antigravity reads `.agents/`
directly; Claude Code reads them through `CLAUDE.md` and `.claude/`. People can read them as the
team's standards too. The backend (BE-BCMTOOLS) has the same layout.

## Rules (`rules/`)

| File | Applies | Covers |
| --- | --- | --- |
| `frontend-standards.md` | always | Stack, layout, non-negotiables, commands, style, skills |
| `vue-app-code.md` | `app/**` | Pages, composables and API calls, UI and formats, accessibility, client-side safety |
| `e2e-tests.md` | `e2e/**`, `playwright.config.ts` | UI tests with mocks, fixtures, locators, smoke tests |
| `ci-cd-docker.md` | `.github/`, `scripts/`, Dockerfile, `nginx/`, `vercel.json`, `middleware.ts`, compose | Required checks, secrets per step, no script injection, Vercel, image, releases |
| `dependencies.md` | `package.json`, lock, `.nvmrc`, Dependabot | npm lock, audit, Dependabot majors, Node version |

## Workflows (`workflows/`, run as `/<name>`)

| Workflow | When |
| --- | --- |
| `/verify` | Before every push: all local quality gates |
| `/sync-dev` | Merge DEV-BCMTOOLS into your branch, resolve conflicts |
| `/add-page` | A new or changed page or feature |
| `/pre-pr-review` | Before opening a pull request |
| `/release-prod` | DEV-BCMTOOLS → PROD-BCMTOOLS |
| `/add-dependency` | Add, update or remove an npm package |
| `/fix-dependabot-pr` | A Dependabot pull request fails CI |
| `/update-ci-pins` | Update an action, gitleaks, the Vercel CLI or a base image |

In Claude Code the same workflows are slash commands from `.claude/commands/`, each a pointer to
the file here: edit the workflow here, never the pointer.

## Skills (`skills/`, and the same copies in `../.claude/skills/` for Claude Code)

| Skill | Source | Updated with |
| --- | --- | --- |
| `ci-cd-and-automation` | addyosmani/agent-skills | `npx skills update` (locked in `../skills-lock.json`) |
| `security-review` | getsentry/skills | `npx skills update` (locked) |
| `graphify` | Graphify-Labs/graphify | `npx skills update` (locked) |
| `modern-web-guidance` | GoogleChrome (npm `modern-web-guidance`) | its own installer: `npx -y modern-web-guidance@latest update` |

The `skills` CLI writes both copies (`.agents/skills/` for Antigravity, `.claude/skills/` for
Claude Code) and the lock. A fresh clone restores the locked versions with
`npx skills experimental_install -a antigravity claude-code`. Never edit a skill's files by hand:
they are overwritten on update. Put project-specific instructions in the rules instead.

`.claude/settings.json` runs `graphify update .` in the background after each Claude Code turn,
so `graphify-out/` (not in Git) stays current. Build it once with `/graphify .`.

The rules restate what CI enforces (`.github/workflows/ci.yml`, `docs/ci-cd.md`). When a rule and
CI disagree, CI is right: fix the rule in the same pull request.
