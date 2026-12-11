/**
 * GET /api/health — liveness check for the Vercel deployment and the local dev server.
 * Vercel Function using the Web-standard signature (Request -> Response).
 */
export function GET(): Response {
  return Response.json({ ok: true, service: 'merp-ai-gm' });
}
