/**
 * Reads how long Gemini asks us to wait after a quota error. The SDK puts the
 * JSON error body in the message, which carries "Please retry in 28.37s" and
 * a RetryInfo detail with "retryDelay": "28s".
 */
export function parseRetryAfterSeconds(message: string): number | undefined {
  const fromDelay = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(message);
  const fromText = /retry in (\d+(?:\.\d+)?)\s*s/i.exec(message);
  const raw = fromDelay?.[1] ?? fromText?.[1];
  if (!raw) return undefined;
  const seconds = Math.ceil(Number.parseFloat(raw));
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 3600) : undefined;
}
