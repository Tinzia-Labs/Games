import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EPHEMERAL_PREFIX, buildEphemeralLifecycleXml, ephemeralExt, ephemeralObjectKey, presignUpload, uploadPrivateObject } from './storage'

describe('buildEphemeralLifecycleXml (merge without clobbering)', () => {
  it('creates a fresh config when none exists', () => {
    const { xml, changed } = buildEphemeralLifecycleXml(null)
    expect(changed).toBe(true)
    expect(xml).toContain('<LifecycleConfiguration>')
    expect(xml).toContain('<Prefix>ephemeral/</Prefix>')
    expect(xml).toContain('<ID>doot-ephemeral-expiry</ID>')
    expect(xml).toContain('<Expiration><Days>1</Days></Expiration>')
  })

  it('is idempotent: no change when our rule is already present', () => {
    const first = buildEphemeralLifecycleXml(null).xml
    const { xml, changed } = buildEphemeralLifecycleXml(first)
    expect(changed).toBe(false)
    expect(xml).toBe(first)
  })

  it('MERGES into an existing config without dropping other rules', () => {
    const existing =
      '<LifecycleConfiguration><Rule><ID>backups-expiry</ID><Filter><Prefix>backups/</Prefix></Filter>' +
      '<Status>Enabled</Status><Expiration><Days>30</Days></Expiration></Rule></LifecycleConfiguration>'
    const { xml, changed } = buildEphemeralLifecycleXml(existing)
    expect(changed).toBe(true)
    expect(xml).toContain('<ID>backups-expiry</ID>') // preserved
    expect(xml).toContain('<ID>doot-ephemeral-expiry</ID>') // added
    expect(xml).toContain('backups/')
    expect(xml).toContain('ephemeral/')
    expect(xml.match(/<\/LifecycleConfiguration>/g)).toHaveLength(1)
  })

  it('treats a blank/garbage existing config as none', () => {
    expect(buildEphemeralLifecycleXml('   ').changed).toBe(true)
    expect(buildEphemeralLifecycleXml('<html></html>').changed).toBe(true)
  })
})

describe('ephemeralExt', () => {
  it('maps content types to extensions', () => {
    expect(ephemeralExt('application/json')).toBe('json')
    expect(ephemeralExt('image/png')).toBe('png')
    expect(ephemeralExt('image/jpeg')).toBe('jpg')
    expect(ephemeralExt('image/webp')).toBe('webp')
  })
})

describe('ephemeralObjectKey', () => {
  it('scopes the key to the room under the ephemeral prefix', () => {
    const key = ephemeralObjectKey('WXYZ', 'abc-123.json')
    expect(key).toBe(`${EPHEMERAL_PREFIX}WXYZ/abc-123.json`)
  })

  it('sanitizes a hostile room code and id (no traversal / injection)', () => {
    const key = ephemeralObjectKey('../../etc', '../../../secret?x=1')
    expect(key).not.toContain('..')
    expect(key).not.toContain('?')
    expect(key.startsWith(EPHEMERAL_PREFIX)).toBe(true)
    // Exactly two slashes: prefix, room segment, id.
    expect(key.match(/\//g)).toHaveLength(2)
  })
})

describe('endpoint routing (server-internal vs browser-facing)', () => {
  const ENV = ['SPACES_ENDPOINT', 'SPACES_INTERNAL_ENDPOINT', 'SPACES_BUCKET', 'SPACES_KEY', 'SPACES_SECRET', 'SPACES_REGION']
  const saved: Record<string, string | undefined> = {}
  const realFetch = globalThis.fetch
  beforeEach(() => {
    for (const k of ENV) saved[k] = process.env[k]
    Object.assign(process.env, {
      SPACES_ENDPOINT: 'http://lan.example:80',
      SPACES_BUCKET: 'doot',
      SPACES_KEY: 'GK000000000000000000000000',
      SPACES_SECRET: '0'.repeat(64),
      SPACES_REGION: 'garage',
    })
  })
  afterEach(() => {
    for (const k of ENV) {
      if (saved[k] === undefined) delete process.env[k]
      else process.env[k] = saved[k]
    }
    globalThis.fetch = realFetch
  })

  it('sends server-side writes to SPACES_INTERNAL_ENDPOINT and keeps presigned URLs public', async () => {
    process.env.SPACES_INTERNAL_ENDPOINT = 'http://garage:3900/'
    const urls: string[] = []
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      urls.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
      return new Response(null, { status: 200 })
    }) as typeof fetch
    await uploadPrivateObject('backups/db/x.sqlite.gz', 'application/gzip', new Uint8Array([1]))
    expect(urls[0]).toBe('http://garage:3900/doot/backups/db/x.sqlite.gz')
    const signed = await presignUpload('uploads/a.png', 'image/png')
    expect(signed.uploadUrl.startsWith('http://lan.example/doot/uploads/a.png')).toBe(true)
  })

  it('falls back to SPACES_ENDPOINT when no internal endpoint is set', async () => {
    delete process.env.SPACES_INTERNAL_ENDPOINT
    const urls: string[] = []
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      urls.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
      return new Response(null, { status: 200 })
    }) as typeof fetch
    await uploadPrivateObject('backups/db/y.sqlite.gz', 'application/gzip', new Uint8Array([1]))
    expect(urls[0]).toBe('http://lan.example/doot/backups/db/y.sqlite.gz')
  })
})
