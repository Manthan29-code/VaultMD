import Constants from 'expo-constants';
import * as Linking from 'expo-linking';

const DEFAULT_GITHUB_REPO = 'Manthan29-code/VaultMD';
const DEFAULT_TIMEOUT_MS = 8000;

export interface ReleaseUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  tagName: string;
  releaseName: string;
  releaseNotes: string;
  downloadUrl: string;
  releasePageUrl: string;
  publishedAt: string | null;
  hasApkAsset: boolean;
}

export type UpdateCheckResult =
  | { status: 'update-available'; release: ReleaseUpdateInfo }
  | { status: 'up-to-date'; currentVersion: string; latestVersion: string }
  | { status: 'no-releases'; currentVersion: string };

interface GitHubAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubAsset[];
}

function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

function parseSemverParts(raw: string): number[] {
  const core = normalizeVersion(raw).split(/[-+]/)[0] ?? '';
  if (!core) return [0, 0, 0];
  return core.split('.').map((part) => {
    const num = Number.parseInt(part, 10);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  });
}

/**
 * Compares two semantic version strings (e.g. "v1.2.0" vs "1.1.9").
 * Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);
  const len = Math.max(pa.length, pb.length, 3);

  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function getCurrentAppVersion(): string {
  return Constants.expoConfig?.version ?? '1.0.0';
}

export function getGitHubRepo(): string {
  const configured = Constants.expoConfig?.extra?.githubRepo;
  return typeof configured === 'string' && configured.trim().length > 0
    ? configured.trim()
    : DEFAULT_GITHUB_REPO;
}

export async function checkForAppUpdate(options?: {
  timeoutMs?: number;
}): Promise<UpdateCheckResult> {
  const currentVersion = normalizeVersion(getCurrentAppVersion());
  const repo = getGitHubRepo();
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      signal: controller.signal,
    });

    if (response.status === 404) {
      return { status: 'no-releases', currentVersion };
    }

    if (!response.ok) {
      throw new Error(`GitHub update check failed (HTTP ${response.status}).`);
    }

    const data = (await response.json()) as GitHubReleaseResponse;
    if (data.draft) {
      return { status: 'no-releases', currentVersion };
    }

    const tagName = data.tag_name ?? '';
    const latestVersion = normalizeVersion(tagName);
    if (!latestVersion) {
      return { status: 'no-releases', currentVersion };
    }

    if (compareSemver(latestVersion, currentVersion) <= 0) {
      return { status: 'up-to-date', currentVersion, latestVersion };
    }

    const apkAsset = data.assets?.find(
      (asset) =>
        typeof asset.name === 'string' &&
        asset.name.toLowerCase().endsWith('.apk') &&
        typeof asset.browser_download_url === 'string' &&
        asset.browser_download_url.length > 0,
    );

    const releasePageUrl = data.html_url || `https://github.com/${repo}/releases/latest`;
    const downloadUrl = apkAsset?.browser_download_url ?? releasePageUrl;

    return {
      status: 'update-available',
      release: {
        currentVersion,
        latestVersion,
        tagName,
        releaseName: data.name?.trim() || `v${latestVersion}`,
        releaseNotes: data.body?.trim() || 'A new version of VaultMD is available.',
        downloadUrl,
        releasePageUrl,
        publishedAt: data.published_at ?? null,
        hasApkAsset: Boolean(apkAsset),
      },
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Update check timed out. Please try again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function openUpdateDownload(release: ReleaseUpdateInfo): Promise<void> {
  await Linking.openURL(release.downloadUrl);
}
