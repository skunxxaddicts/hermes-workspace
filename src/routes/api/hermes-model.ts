import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { json } from '@tanstack/react-start'
import { createFileRoute } from '@tanstack/react-router'
import { isAuthenticated } from '../../server/auth-middleware'

const execFileP = promisify(execFile)

const SSH_HOST = process.env.HERMES_SSH_HOST || 'hermes@76.13.22.211'
const REMOTE_AGENT_DIR =
  process.env.HERMES_REMOTE_AGENT_DIR || 'hermes-agent'

const OPENCODE_GO_MODELS = [
  'deepseek-v4-pro',
  'kimi-k2.6',
  'qwen3.6-plus',
  'glm-5.1',
  'minimax-m2.7',
  'mimo-v2.5-pro',
  'deepseek-v4-flash',
] as const

const MODEL_ALLOWLIST = new Set<string>(OPENCODE_GO_MODELS)

function isSafeModelId(id: string): boolean {
  return MODEL_ALLOWLIST.has(id) || /^[a-zA-Z0-9._\-:/]{1,80}$/.test(id)
}

async function ssh(remoteCmd: string, timeoutMs = 60_000): Promise<string> {
  const { stdout } = await execFileP(
    'ssh',
    [
      '-o',
      'BatchMode=yes',
      '-o',
      'ConnectTimeout=10',
      SSH_HOST,
      remoteCmd,
    ],
    { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 },
  )
  return stdout
}

async function getCurrentModel(): Promise<{
  model: string
  provider: string
  baseUrl: string
}> {
  const out = await ssh(
    `cd ${REMOTE_AGENT_DIR} && docker compose exec -T hermes-agent hermes config show`,
  )
  const match = out.match(
    /Model:\s+\{[^}]*'default':\s*'([^']+)'[^}]*'provider':\s*'([^']+)'[^}]*'base_url':\s*'([^']+)'/,
  )
  if (!match) {
    return { model: '', provider: '', baseUrl: '' }
  }
  return { model: match[1], provider: match[2], baseUrl: match[3] }
}

async function setModel(modelId: string): Promise<void> {
  await ssh(
    `cd ${REMOTE_AGENT_DIR} && docker compose exec -T hermes-agent hermes config set model.default ${modelId}`,
    30_000,
  )
  await ssh(`cd ${REMOTE_AGENT_DIR} && docker compose restart hermes-agent`, 90_000)
}

export const Route = createFileRoute('/api/hermes-model')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isAuthenticated(request)) {
          return json({ ok: false, error: 'Unauthorized' }, { status: 401 })
        }
        try {
          const current = await getCurrentModel()
          return json({
            ok: true,
            current,
            available: OPENCODE_GO_MODELS,
            sshHost: SSH_HOST,
          })
        } catch (err) {
          return json(
            {
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            },
            { status: 502 },
          )
        }
      },
      POST: async ({ request }) => {
        if (!isAuthenticated(request)) {
          return json({ ok: false, error: 'Unauthorized' }, { status: 401 })
        }
        const body = (await request.json().catch(() => ({}))) as {
          model?: string
        }
        const model = (body.model || '').trim()
        if (!model) {
          return json(
            { ok: false, error: 'Missing "model" in body' },
            { status: 400 },
          )
        }
        if (!isSafeModelId(model)) {
          return json(
            { ok: false, error: `Refused unsafe model id: ${model}` },
            { status: 400 },
          )
        }
        try {
          await setModel(model)
          const current = await getCurrentModel()
          return json({ ok: true, current })
        } catch (err) {
          return json(
            {
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            },
            { status: 502 },
          )
        }
      },
    },
  },
})
