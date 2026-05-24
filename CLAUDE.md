# hermes-workspace — Claude Code session context

You are operating in the **hermes-workspace** repo (GUI/SPA for Hermes Agent).
This is the sibling/dashboard layer to **hermes-agent** (`../hermes-agent`,
github.com/skunxxaddicts/vexxa).

> **Read first:** README.md, AGENTS.md (if present), and `docs/` for repo-
> specific conventions. Then this file for owner/project context.

---

## What this repo is

- Hermes Workspace — Vite SPA dashboard for the Hermes Agent runtime.
- Connects to a Hermes Agent's OpenAI-compatible API (port 8642).
- Provides chat UI, kanban, cron jobs, agent control, terminal, file ops.
- Repo: github.com/outsourc-e/hermes-workspace (upstream).

## Deployment state (2026-05-20)

**hermes-agent is already deployed.** Workspace connects to it.

| Thing | Value |
|---|---|
| Agent host | Hostinger KVM 4, Jakarta, Ubuntu 24.04 |
| Agent domain | `agent.vexxa.cloud` (Caddy + TLS) |
| Agent IP | `76.13.22.211` |
| SSH | `ssh hermes@76.13.22.211` (key-only; passphrase in Mac Keychain) |
| Agent repo | github.com/skunxxaddicts/vexxa |
| Agent path on VPS | `/home/hermes/hermes-agent` |
| Stack | Docker Compose: agent + Caddy + Postiz + n8n + DocuSeal + Postgres + Redis |
| MCP servers | filesystem (14), supabase (29), github (26) — all working |
| Bot name | VEXXA (stored in agent memory) |
| Telegram user_id (allowlist) | `7055294718` |
| Supabase project | `qxatgcflgefeheuspryh` (VRMS, Tokyo region) |

## Connecting workspace → agent

Per `.env.example`:
- `HERMES_API_URL=https://agent.vexxa.cloud`
- `HERMES_API_TOKEN=<same hex string as API_SERVER_KEY in agent's .env on VPS>`

Fetch the token:
```bash
ssh hermes@76.13.22.211 'grep ^API_SERVER_KEY ~/hermes-agent/.env | cut -d= -f2'
```

## Current blocker (D2 of post-deploy plan)

Agent's inference provider is **free-tier Gemini**, which Hermes refuses to use
as default because the free quota (250 req/day for `gemini-2.5-flash`) won't
sustain agent loops (3–10 calls per user turn).

**Need a paid or workable-free provider** before bot can run real work:

| Provider | Cost | Status |
|---|---|---|
| **OpenRouter** | pay-as-you-go, $10 topup | recommended — one key, all models |
| **Groq** | free tier, fast | quick free path with `llama-3.3-70b-versatile` |
| **DeepSeek** | free tier (V3) | viable free option |
| **Gemini paid** | $0.075–0.30/M Flash | enable billing on Google Cloud project |

To configure (on VPS):
```bash
docker compose exec hermes-agent hermes model
# pick provider → paste key → pick model
docker compose restart hermes-agent
```

## Post-deploy plan (D1–D8)

See `../hermes-agent/docs/POST-DEPLOY.md` for the full sequenced plan.

- **D1 — Security baseline** ✓ done (privacy.redact_pii, memory.memory_enabled)
- **D2 — MCP tooling** — mostly done; blocked on paid AI provider
- **D3 — Backups** — weekly `hermes backup` + `pg_dump`, rsync off-VPS
- **D4 — Collaboration** — kanban boards (`music-label`/`content`/`ops`), 8 profiles, SOUL files
- **D5 — First cron** — morning scrape → briefing to Telegram
- **D6 — Monitoring** — UptimeRobot on `agent.vexxa.cloud`
- **D7 — Cleanup** — prune duplicate Gemini key, update build plan
- **D8 — Workspace deploy** — once viral-music ships, deploy this SPA to e.g. `workspace.vexxa.cloud` (Caddy reverse-proxy)

## Owner context

- User is **dimensi.imaji.2020@gmail.com**, runs music label + content ops
  ("VRMS"). Indonesian timezone. Prefers Hostinger Indonesia.
- Style: terse, prefers caveman-mode responses (look for `/caveman` skill or
  treat as default if statusline shows `[CAVEMAN]`).
- Wants to do work **inside Hermes** (bot via Telegram or this workspace GUI)
  rather than back-and-forth with Claude on Mac terminal. Once paid AI is wired
  to Hermes, hand setup tasks (D3–D7) to the bot.
- Bot can: edit configs, run container shell, modify repo files, call MCP
  (Supabase/GitHub/filesystem). Bot can't: SSH to VPS host, push git
  (no creds in container), touch DNS / Hostinger dashboard / external accounts.

## Hard rules (carry over from hermes-agent)

- **Ad spend** — signed one-time token only. Agent never holds standing ad-API
  access. Build approval microservice before adding any ad key.
- **n8n** — internal Docker network only. Never publish port 5678.
- **PII** — `redact_pii: true` always on.
- **Telegram** — allowlist only (`TELEGRAM_ALLOWED_USERS`).
- **Secrets** — `.env` only. Never `config.yaml`, never committed.
- **Workspace remote exposure** — never serve on `0.0.0.0` without
  `HERMES_PASSWORD` set (default refuses to start; don't bypass).

## Useful commands

```bash
# On Mac — run workspace locally pointing at remote agent
cd "/Users/skunxxaddicts/Documents/DEV/VRMS DEV/hermes-workspace"
pnpm install
cp .env.example .env
# fill HERMES_API_URL and HERMES_API_TOKEN
pnpm dev   # localhost:3000 (or per package.json)

# On VPS — agent ops (SSH first)
ssh hermes@76.13.22.211
cd hermes-agent
docker compose ps
docker compose logs -f hermes-agent
docker compose exec hermes-agent hermes model       # change provider
docker compose exec hermes-agent hermes mcp list    # check MCPs
docker compose exec hermes-agent hermes auth list   # credential pool
docker compose exec hermes-agent hermes config edit # nano now baked in
```

## Related files

- `../hermes-agent/docs/HERMES-BUILD-PLAN.md` — pre-deploy phases (L1–L7)
- `../hermes-agent/docs/POST-DEPLOY.md` — post-deploy (D1–D8)
- `../hermes-agent/AGENTS.md` — agent runtime rules
- `../hermes-agent/.env.example` — agent env vars
- `./memory/` — daily logs, goals, swarm state (workspace's own memory)
