/** Timed public fetches — never hang the UI waiting on a slow RPC. */

const DEFAULT_MS = 4500;

export async function fetchWithTimeout(
  url: string,
  init: RequestInit & { timeoutMs?: number; revalidate?: number } = {},
): Promise<Response> {
  const { timeoutMs = DEFAULT_MS, revalidate = 45, ...rest } = init;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...rest,
      signal: controller.signal,
      next: { revalidate },
    });
  } finally {
    clearTimeout(timer);
  }
}
