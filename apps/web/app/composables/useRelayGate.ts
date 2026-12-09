import { relayAuthBase } from '../utils/relayAuth'

/**
 * Whether this deployment's relay sits behind the authorization gateway, and where
 * its token endpoint is. Set at runtime with NUXT_PUBLIC_RELAY_AUTH=1 (the self-host
 * stack does); off by default, so a public/open relay is used exactly as before.
 */
export function useRelayGate(): { enabled: boolean; base: string } {
  const pub = useRuntimeConfig().public
  const flag = pub.relayAuth as unknown
  const enabled = flag === true || flag === 1 || flag === '1' || flag === 'true'
  return { enabled, base: enabled ? relayAuthBase(String(pub.relayUrl)) : '' }
}
