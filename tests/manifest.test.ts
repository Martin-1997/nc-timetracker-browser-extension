import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JS build script
import { buildManifest, manifestVersion } from '../scripts/manifest.js'
import pkg from '../package.json'

describe('manifest', () => {
  it('derives a browser-compatible version', () => {
    expect(manifestVersion('1.2.3')).toBe('1.2.3')
    expect(manifestVersion('1.2.3-beta.1')).toBe('1.2.3')
    expect(() => manifestVersion('x')).toThrow()
  })
  it('uses the package version', () => {
    expect(buildManifest('chrome', pkg).version).toBe(manifestVersion(pkg.version))
  })
  it('builds a Chrome MV3 manifest with a service worker', () => {
    const m = buildManifest('chrome', { version: '1.0.0-rc.1', description: 'd' })
    expect(m.manifest_version).toBe(3)
    expect(m.background).toEqual({ service_worker: 'background.js', type: 'module' })
    expect(m.version_name).toBe('1.0.0-rc.1')
    expect(m.browser_specific_settings).toBeUndefined()
  })
  it('builds a Firefox MV3 manifest with background scripts and a gecko id', () => {
    const m = buildManifest('firefox', { version: '1.0.0', description: 'd' })
    expect(m.background).toEqual({ scripts: ['background.js'], type: 'module' })
    expect(m.browser_specific_settings.gecko.id).toBeTruthy()
    expect(m.version_name).toBeUndefined()
  })
  it('only asks for minimal permissions up front', () => {
    const m = buildManifest('chrome', pkg)
    expect(m.permissions).toEqual(['storage', 'alarms'])
    expect(m.host_permissions).toBeUndefined()
    expect(m.optional_host_permissions).toContain('https://*/*')
    expect(m.optional_host_permissions).not.toContain('http://*/*')
  })
  it('rejects unknown targets', () => {
    expect(() => buildManifest('safari', pkg)).toThrow()
  })
})
