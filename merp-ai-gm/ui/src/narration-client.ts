import { isNarrationResponse, type NarrationRequest, type NarrationResponse } from '../../gm-controller';

/** POST /api/narrate. Throws on network errors, non-200 statuses and malformed replies. */
export async function requestNarration(request: NarrationRequest, fetchImpl: typeof fetch = fetch): Promise<NarrationResponse> {
  const res = await fetchImpl('/api/narrate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = typeof body === 'object' && body !== null && 'message' in body ? String(body.message) : `HTTP ${res.status}`;
    throw new Error(`Narration request failed: ${message}`);
  }
  if (!isNarrationResponse(body)) throw new Error('Narration reply was malformed.');
  return body;
}
