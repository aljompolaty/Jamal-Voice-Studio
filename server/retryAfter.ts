/**
 * Reads how long Gemini asks us to wait after a quota error. The SDK puts the
 * JSON error body in the message, which carries "Please retry in 28.37s" and
 * a RetryInfo detail with "retryDelay": "28s".
 */
export function parseRetryAfterSeconds(message: string, maxSeconds = 3600): number | undefined {
  const fromDelay = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(message);
  const fromText = /retry in (\d+(?:\.\d+)?)\s*s/i.exec(message);
  const raw = fromDelay?.[1] ?? fromText?.[1];
  if (!raw) return undefined;
  const seconds = Math.ceil(Number.parseFloat(raw));
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, maxSeconds) : undefined;
}

/**
 * True when a quota error is the per-day limit (e.g. the free tier's 10 TTS
 * requests per model per day), which waiting a minute will not clear.
 */
export function isDailyQuotaError(message: string): boolean {
  return /PerDay|per day/i.test(message);
}

/** One short line for logs instead of the SDK's full JSON error and stack. */
export function summarizeUpstreamError(message: string): string {
  let text = message;
  const json = message.indexOf('{');
  if (json >= 0) {
    try {
      const parsed = JSON.parse(message.slice(json)) as { error?: { message?: string } };
      if (parsed.error?.message) text = parsed.error.message;
    } catch {
      // Not JSON; use the raw message.
    }
  }
  const lines = text.split('\n').map((l) => l.replace(/^\*\s*/, '').trim()).filter(Boolean);
  // Gemini puts the useful detail ("Quota exceeded for metric …") on a later line.
  const detail = lines.find((l) => /quota exceeded/i.test(l)) ?? lines[0] ?? '';
  return detail.length > 220 ? `${detail.slice(0, 217)}…` : detail;
}

/** "11h 21m" / "45m" for logs and messages. */
export function formatWait(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.ceil((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
}
