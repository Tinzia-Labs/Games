import { afterEach, describe, expect, it } from 'vitest'
import { emulatorDataPath, setEmulatorDataPath } from './emulator'

describe('setEmulatorDataPath', () => {
  afterEach(() => setEmulatorDataPath(undefined))

  it('defaults to the public EmulatorJS CDN', () => {
    expect(emulatorDataPath()).toBe('https://cdn.emulatorjs.org/stable/data/')
  })

  it('uses a configured local mirror and normalizes the trailing slash', () => {
    setEmulatorDataPath('/emulatorjs/data')
    expect(emulatorDataPath()).toBe('/emulatorjs/data/')
  })

  it('falls back to the CDN for an empty value', () => {
    setEmulatorDataPath('/x/')
    setEmulatorDataPath('  ')
    expect(emulatorDataPath()).toBe('https://cdn.emulatorjs.org/stable/data/')
  })
})
