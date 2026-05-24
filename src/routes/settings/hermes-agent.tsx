import { createFileRoute } from '@tanstack/react-router'
import { usePageTitle } from '@/hooks/use-page-title'
import { HermesAgentScreen } from '@/screens/settings/hermes-agent-screen'

export const Route = createFileRoute('/settings/hermes-agent')({
  ssr: false,
  component: function SettingsHermesAgentRoute() {
    usePageTitle('Hermes Agent · Model')
    return <HermesAgentScreen />
  },
})
