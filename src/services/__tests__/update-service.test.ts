import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { checkForAppUpdate, compareSemver } from '../update-service';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      version: '1.0.0',
      extra: {
        githubRepo: 'Manthan29-code/VaultMD',
      },
    },
  },
}));

jest.mock('expo-linking', () => ({
  openURL: jest.fn(),
}));

describe('services/update-service', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('compares semantic versions with or without leading v', () => {
    expect(compareSemver('v1.2.0', '1.1.9')).toBe(1);
    expect(compareSemver('1.0.1', '1.0.0')).toBe(1);
    expect(compareSemver('v1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('1.0.0', '1.0.1')).toBe(-1);
  });

  it('returns update-available with APK asset url when newer release exists', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: 'v1.1.0',
        name: 'VaultMD v1.1.0',
        body: '- Added GitHub release update checker',
        html_url: 'https://github.com/Manthan29-code/VaultMD/releases/tag/v1.1.0',
        published_at: '2026-12-21T12:00:00Z',
        assets: [
          {
            name: 'vaultmd-v1.1.0-arm64.apk',
            browser_download_url:
              'https://github.com/Manthan29-code/VaultMD/releases/download/v1.1.0/vaultmd-v1.1.0-arm64.apk',
          },
        ],
      }),
    })) as unknown as typeof fetch;

    const result = await checkForAppUpdate();
    expect(result.status).toBe('update-available');
    if (result.status === 'update-available') {
      expect(result.release.latestVersion).toBe('1.1.0');
      expect(result.release.hasApkAsset).toBe(true);
      expect(result.release.downloadUrl).toContain('vaultmd-v1.1.0-arm64.apk');
      expect(result.release.releaseNotes).toContain('GitHub release update checker');
    }
  });

  it('returns up-to-date when release matches installed version', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: 'v1.0.0',
        html_url: 'https://github.com/Manthan29-code/VaultMD/releases/tag/v1.0.0',
        assets: [],
      }),
    })) as unknown as typeof fetch;

    const result = await checkForAppUpdate();
    expect(result).toEqual({
      status: 'up-to-date',
      currentVersion: '1.0.0',
      latestVersion: '1.0.0',
    });
  });

  it('returns no-releases on 404', async () => {
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 404,
    })) as unknown as typeof fetch;

    const result = await checkForAppUpdate();
    expect(result).toEqual({
      status: 'no-releases',
      currentVersion: '1.0.0',
    });
  });
});
