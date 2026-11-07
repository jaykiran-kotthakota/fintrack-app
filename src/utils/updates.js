/**
 * Is the remote APK release newer than the installed build?
 * @param remote  releases.json entry: { version, versionCode, apkUrl, notes }
 * @param localVersionCode  Application.nativeBuildVersion (string on Android) or number
 */
export function compareRelease(remote, localVersionCode) {
  const remoteCode = Number(remote?.versionCode);
  const localCode = Number(localVersionCode);
  if (localVersionCode == null || !Number.isFinite(localCode) || !Number.isFinite(remoteCode)) return { available: false };
  if (typeof remote.apkUrl !== 'string' || !remote.apkUrl.startsWith('https://')) return { available: false };
  if (remoteCode <= localCode) return { available: false };
  return { available: true, version: remote.version, apkUrl: remote.apkUrl, notes: remote.notes };
}
