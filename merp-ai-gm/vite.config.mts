import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { existsSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';

const projectDir = fileURLToPath(new URL('.', import.meta.url));
const apiDir = path.join(projectDir, 'api');

/** Server-only variables the dev API may read from .env / .env.local (never exposed to the browser bundle). */
const SERVER_ENV_PREFIXES = ['OPENAI_'];

type WebHandler = (request: Request) => Response | Promise<Response>;

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  return Buffer.concat(chunks);
}

/**
 * Dev-only: serves /api/<name> from api/<name>.ts with the same Web-standard
 * handler signature Vercel uses (export function GET/POST(request: Request): Response),
 * so `npm run dev` works without the Vercel CLI. Production routing is done by Vercel.
 */
function vercelApiDev(): Plugin {
  return {
    name: 'merp-vercel-api-dev',
    apply: 'serve',
    configureServer(server) {
      // Vercel injects these in production; locally they come from .env.local in the project folder.
      const env = loadEnv(server.config.mode, projectDir, SERVER_ENV_PREFIXES);
      for (const [key, value] of Object.entries(env)) process.env[key] ??= value;
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (!url.pathname.startsWith('/api/')) {
          next();
          return;
        }
        const name = url.pathname.slice('/api/'.length);
        // Underscore paths (api/_lib) are helpers, not routes, as on Vercel; the regex below rejects them.
        const method = (req.method ?? 'GET').toUpperCase();
        void (async () => {
          try {
            const file = path.join(apiDir, `${name}.ts`);
            if (!/^[a-z0-9-]+$/.test(name) || !existsSync(file)) {
              res.statusCode = 404;
              res.end('Not found');
              return;
            }
            const mod: unknown = await server.ssrLoadModule(file);
            const handler = typeof mod === 'object' && mod !== null ? (mod as Record<string, unknown>)[method] : undefined;
            if (typeof handler !== 'function') {
              res.statusCode = 405;
              res.end('Method not allowed');
              return;
            }
            const headers = new Headers();
            for (const [key, value] of Object.entries(req.headers)) {
              if (typeof value === 'string') headers.set(key, value);
              else if (Array.isArray(value)) for (const v of value) headers.append(key, v);
            }
            const body = method === 'GET' || method === 'HEAD' ? undefined : new Uint8Array(await readBody(req));
            const request = new Request(url.toString(), { method, headers, ...(body ? { body } : {}) });
            const response = await (handler as WebHandler)(request);
            res.statusCode = response.status;
            response.headers.forEach((value, key) => res.setHeader(key, value));
            res.end(Buffer.from(await response.arrayBuffer()));
          } catch (error: unknown) {
            server.config.logger.error(`[api] ${url.pathname}: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
            res.statusCode = 500;
            res.end('Internal error');
          }
        })();
      });
    },
  };
}

// The React UI lives in ./ui; Vercel Functions live in ./api.
export default defineConfig({
  root: 'ui',
  plugins: [react(), vercelApiDev()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: { outDir: '../dist', emptyOutDir: true },
  // SQLite-WASM locates its .wasm file relative to its own module: keep it out of dependency pre-bundling,
  // and bundle the save worker as an ES module (it imports SQLite).
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  worker: { format: 'es' },
});
