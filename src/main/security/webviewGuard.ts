export interface WebviewAttachPreferences {
  preload?: string;
  nodeIntegration?: boolean;
  nodeIntegrationInWorker?: boolean;
  nodeIntegrationInSubFrames?: boolean;
  contextIsolation?: boolean;
  webSecurity?: boolean;
  allowRunningInsecureContent?: boolean;
}

/**
 * Enforce hardened webPreferences and safe URL schemes on `<webview>` attachments.
 * Returns `false` if the target URL should be blocked.
 */
export function sanitizeWebviewPreferences(
  webPreferences: WebviewAttachPreferences,
  src: string | undefined,
): boolean {
  delete webPreferences.preload;
  webPreferences.nodeIntegration = false;
  webPreferences.nodeIntegrationInWorker = false;
  webPreferences.nodeIntegrationInSubFrames = false;
  webPreferences.contextIsolation = true;
  webPreferences.webSecurity = true;
  webPreferences.allowRunningInsecureContent = false;

  if (!src || src === 'about:blank') return true;
  try {
    const parsed = new URL(src);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
