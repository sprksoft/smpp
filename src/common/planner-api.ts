// Shared access to the planner API, so widgets that ask for the same range
// (the planner and "volgende vak" both load today) make one request.

const CACHE_TTL_MS = 60_000;

const cache = new Map<string, { time: number; data: Promise<unknown> }>();

export function fetchPlannedElements(
  schoolHost: string,
  user: string,
  from: string,
  to: string = from
): Promise<unknown> {
  const url = `https://${schoolHost}/planner/api/v1/planned-elements/user/${user}?from=${from}&to=${to}`;
  const cached = cache.get(url);
  if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
    return cached.data;
  }

  const data = fetch(url).then((response) => {
    if (!response.ok) {
      throw new Error("Failed to fetch planner data");
    }
    return response.json() as Promise<unknown>;
  });
  cache.set(url, { time: Date.now(), data });
  // Don't keep a failed request around.
  data.catch(() => {
    if (cache.get(url)?.data === data) cache.delete(url);
  });
  return data;
}
