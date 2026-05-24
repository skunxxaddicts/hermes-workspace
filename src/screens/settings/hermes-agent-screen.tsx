import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'

type HermesModelResponse = {
  ok: boolean
  current?: { model: string; provider: string; baseUrl: string }
  available?: string[]
  sshHost?: string
  error?: string
}

async function fetchModel(): Promise<HermesModelResponse> {
  const res = await fetch('/api/hermes-model')
  return (await res.json()) as HermesModelResponse
}

async function switchModel(model: string): Promise<HermesModelResponse> {
  const res = await fetch('/api/hermes-model', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model }),
  })
  return (await res.json()) as HermesModelResponse
}

export function HermesAgentScreen() {
  const qc = useQueryClient()
  const { data, isLoading, error } = useQuery({
    queryKey: ['hermes-model'],
    queryFn: fetchModel,
  })

  const mut = useMutation({
    mutationFn: switchModel,
    onSuccess: (resp, variables) => {
      if (resp.ok) {
        toast(`Switched to ${variables} — agent restarted`, { type: 'success' })
        qc.invalidateQueries({ queryKey: ['hermes-model'] })
      } else {
        toast(resp.error || 'Switch failed', { type: 'error' })
      }
    },
    onError: (err: unknown) => {
      toast(err instanceof Error ? err.message : String(err), { type: 'error' })
    },
  })

  const current = data?.current?.model || ''
  const provider = data?.current?.provider || ''
  const baseUrl = data?.current?.baseUrl || ''
  const available = data?.available ?? []

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Hermes Agent · Model</h1>
        <p className="text-sm text-muted-foreground">
          Switch the model used by the deployed hermes-agent on{' '}
          <code className="rounded bg-muted px-1 py-0.5 text-xs">
            {data?.sshHost || 'remote VPS'}
          </code>
          . Changes apply globally and restart the container.
        </p>
      </header>

      <section className="rounded-lg border bg-card p-4">
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">
          Current
        </h2>
        {isLoading ? (
          <p className="text-sm">Loading…</p>
        ) : error ? (
          <p className="text-sm text-destructive">
            {(error as Error).message}
          </p>
        ) : !data?.ok ? (
          <p className="text-sm text-destructive">{data?.error}</p>
        ) : (
          <dl className="grid grid-cols-[120px_1fr] gap-y-1 text-sm">
            <dt className="text-muted-foreground">Model</dt>
            <dd className="font-mono">{current}</dd>
            <dt className="text-muted-foreground">Provider</dt>
            <dd className="font-mono">{provider}</dd>
            <dt className="text-muted-foreground">Endpoint</dt>
            <dd className="break-all font-mono text-xs">{baseUrl}</dd>
          </dl>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-muted-foreground">
          OpenCode Go models
        </h2>
        <ul className="grid gap-2">
          {available.map((m) => {
            const isActive = m === current
            return (
              <li
                key={m}
                className={cn(
                  'flex items-center justify-between rounded-md border bg-card px-3 py-2',
                  isActive && 'border-primary',
                )}
              >
                <span className="font-mono text-sm">{m}</span>
                <Button
                  size="sm"
                  variant={isActive ? 'secondary' : 'default'}
                  disabled={isActive || mut.isPending}
                  onClick={() => mut.mutate(m)}
                >
                  {isActive
                    ? 'Active'
                    : mut.isPending && mut.variables === m
                      ? 'Switching…'
                      : 'Activate'}
                </Button>
              </li>
            )
          })}
        </ul>
        {mut.isPending && (
          <p className="text-xs text-muted-foreground">
            Restarting hermes-agent container — ~30s.
          </p>
        )}
      </section>
    </div>
  )
}
