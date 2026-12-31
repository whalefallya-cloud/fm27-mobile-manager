import { describe, expect, it } from 'vitest';
import { compareVersions, parseOtaManifest } from '../otaUpdater';

describe('otaUpdater helpers', () => {
  it('compares semver strings accurately', () => {
    expect(compareVersions('3.2.1', '3.2.0')).toBeGreaterThan(0);
    expect(compareVersions('v3.2.0', '3.2.0')).toBe(0);
    expect(compareVersions('3.1.9', '3.2.0')).toBeLessThan(0);
    expect(compareVersions('3.10.0', '3.2.9')).toBeGreaterThan(0);
    expect(compareVersions('4.0', '3.9.9')).toBeGreaterThan(0);
  });

  it('validates and normalizes OTA manifests', () => {
    expect(parseOtaManifest(null)).toBeNull();
    expect(parseOtaManifest({ version: '3.2.1' })).toBeNull();
    expect(parseOtaManifest({ version: '3.2.1', url: 'ftp://bad.example/a.zip' })).toBeNull();

    const parsed = parseOtaManifest({
      version: 'v3.2.1',
      url: 'https://example.com/fm27-ota-v3.2.1.zip',
      sha256: 'abc123',
      minNativeVersion: '3.2.0',
      notes: 'Bug fixes'
    });
    expect(parsed).toEqual({
      version: '3.2.1',
      url: 'https://example.com/fm27-ota-v3.2.1.zip',
      sha256: 'abc123',
      minNativeVersion: '3.2.0',
      notes: 'Bug fixes',
      notesEn: undefined,
      builtAt: undefined
    });
  });
});
