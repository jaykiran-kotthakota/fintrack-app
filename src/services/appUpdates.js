import * as Updates from 'expo-updates';

// Short description of what's running, e.g. "v1.1.0 · update of 22 Oct"
export function currentVersionLabel(appVersion) {
  if (!Updates.isEnabled) return `v${appVersion} · development`;
  if (Updates.isEmbeddedLaunch || !Updates.createdAt) return `v${appVersion} · built-in`;
  const date = Updates.createdAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return `v${appVersion} · update of ${date}`;
}

/**
 * Checks EAS Update for a newer bundle on this build's channel and downloads it.
 * Resolves to 'unsupported' | 'latest' | 'downloaded'. Call applyUpdate() to restart into it.
 */
export async function checkAndDownloadUpdate() {
  if (!Updates.isEnabled) return 'unsupported';
  const check = await Updates.checkForUpdateAsync();
  if (!check.isAvailable) return 'latest';
  await Updates.fetchUpdateAsync();
  return 'downloaded';
}

export function applyUpdate() {
  return Updates.reloadAsync();
}
