import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { revalidateByPath, revalidateByTag } from '@alicloud-esa/functions';
import { renderToReadableStream, renderToString } from 'react-dom/server';
import { App, type StreamStagePromises } from './App';
import {
  parseNotesFromCookieHeader,
  noteHeaders,
  type NoteEntry,
} from './notes';
import type { InitialAppData, StreamStageResult } from './types';

const INTERESTING_HEADERS = [
  'host',
  'user-agent',
  'accept',
  'accept-language',
  'x-forwarded-proto',
  'x-forwarded-host',
  'x-real-ip',
];

const FALLBACK_TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title><!--ssr-title--></title>
  </head>
  <body class="flex min-h-screen flex-col">
    <div id="root" class="flex min-h-screen flex-col"><!--ssr-outlet--></div>
    <script id="__ESA_INITIAL_DATA__" type="application/json"><!--ssr-data--></script>
  </body>
</html>`;

let cachedTemplate: string | null = null;

async function getHtmlTemplate(): Promise<string> {
  if (cachedTemplate) return cachedTemplate;
  const selfDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(selfDir, 'index.html'),
    path.resolve(process.cwd(), 'dist', 'index.html'),
    path.resolve(process.cwd(), 'index.html'),
  ];
  for (const candidate of candidates) {
    try {
      const content = await fs.readFile(candidate, 'utf8');
      if (content.includes('<!--ssr-outlet-->')) {
        cachedTemplate = content;
        return content;
      }
    } catch {
      // try next candidate
    }
  }
  return FALLBACK_TEMPLATE;
}

function escapeJsonForScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

function renderHtml(template: string, title: string, initialData: InitialAppData): string {
  const markup = renderToString(<App initialData={initialData} />);
  return template
    .replace('<!--ssr-title-->', title)
    .replace('<!--ssr-outlet-->', markup)
    .replace('<!--ssr-data-->', escapeJsonForScript(initialData));
}

function makeStage(
  stageIndex: number,
  stageNumber: string,
  delayMs: number,
  shellStartMs: number
): Promise<StreamStageResult> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const now = Date.now();
      resolve({
        stageIndex,
        stageNumber,
        delayMs,
        completedAt: new Date(now).toISOString(),
        elapsedMs: now - shellStartMs,
        runtime: `Node ${process.version}`,
        boundary: `React 19 renderToReadableStream #${stageIndex}`,
      });
    }, delayMs);
  });
}

interface EdgeContextLike {
  hostname?: string;
  protocol?: string;
  clientAddress?: string;
  traceId?: string;
}

export default {
  async fetch(request: Request, ctx?: EdgeContextLike): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/$/, '') || '/';

    if (pathname === '/api/time' && request.method === 'GET') {
      return Response.json(
        {
          timestamp: new Date().toISOString(),
          epochMs: Date.now(),
          requestId: randomUUID(),
          framework: 'vite-ssr',
          runtime: `Node ${process.version}`,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (pathname === '/api/echo' && request.method === 'POST') {
      let rawMessage = '';
      try {
        const body = (await request.json()) as { message?: unknown };
        rawMessage = typeof body?.message === 'string' ? body.message : '';
      } catch {
        return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
      }
      const trimmed = rawMessage.trim();
      if (!trimmed) {
        return Response.json({ error: 'Field "message" is required' }, { status: 400 });
      }
      const bytes = Buffer.byteLength(trimmed, 'utf8');
      const sha256 = createHash('sha256').update(trimmed, 'utf8').digest('hex');
      return Response.json(
        {
          ok: true,
          requestId: randomUUID(),
          receivedAt: new Date().toISOString(),
          message: trimmed,
          bytes,
          sha256,
          runtime: `Node ${process.version}`,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (pathname === '/api/notes' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        intent?: string;
        author?: string;
        message?: string;
      };
      const isHttps = url.protocol === 'https:';
      if (body.intent === 'clear') {
        return Response.json(
          { ok: true, notes: [] },
          {
            headers: noteHeaders([], isHttps),
          }
        );
      }
      const author = String(body.author || 'ESA Engineer').trim().slice(0, 40) || 'ESA Engineer';
      const message = String(body.message || '').trim().slice(0, 240);
      if (!message) {
        return Response.json({ ok: false, error: 'Note message cannot be empty.' }, { status: 400 });
      }
      const existing = parseNotesFromCookieHeader(request.headers.get('cookie'));
      const entry: NoteEntry = {
        id: randomUUID().slice(0, 6),
        author,
        message,
        createdAt: new Date().toISOString(),
      };
      const next = [entry, ...existing].slice(0, 8);
      return Response.json(
        { ok: true, savedId: entry.id, notes: next },
        {
          headers: noteHeaders(next, isHttps),
        }
      );
    }

    if (pathname === '/api/revalidate/functions' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      if (body?.mode !== 'path' && body?.mode !== 'tag') {
        return Response.json({ error: 'Expected path or tag' }, { status: 400 });
      }
      const result = body.mode === 'path'
        ? await revalidateByPath('/revalidate')
        : await revalidateByTag('revalidate-demo');
      return Response.json({ ok: true, result }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    const template = await getHtmlTemplate();

    if (pathname === '/') {
      const initialData: InitialAppData = {
        pathname,
        page: { route: 'overview', builtAt: __BUILD_TIME__ },
      };
      return new Response(
        renderHtml(template, 'ESA Native Vite SSR Hybrid Rendering Template', initialData),
        { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
    }

    if (pathname === '/ssg') {
      const initialData: InitialAppData = {
        pathname,
        page: { route: 'ssg', builtAt: __BUILD_TIME__, buildId: __BUILD_ID__ },
      };
      return new Response(
        renderHtml(template, 'SSG · ESA Native Vite SSR Hybrid Rendering Template', initialData),
        {
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'CDN-Cache-Control': 'public, max-age=31536000, immutable',
            'Cache-Control': 'public, max-age=0, s-maxage=31536000, immutable',
            'Cache-Tag': 'ssg-snapshot',
          },
        }
      );
    }

    if (pathname === '/isr') {
      const initialData: InitialAppData = {
        pathname,
        page: {
          route: 'isr',
          generatedAt: new Date().toISOString(),
          generationId: randomUUID().slice(0, 8),
          ttlSeconds: 10,
          swrSeconds: 60,
          tag: 'isr-demo',
        },
      };
      return new Response(
        renderHtml(template, 'ISR · ESA Native Vite SSR Hybrid Rendering Template', initialData),
        {
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'CDN-Cache-Control': 'public, max-age=10, stale-while-revalidate=60',
            'Cache-Control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=60',
            'Cache-Tag': 'isr-demo',
          },
        }
      );
    }

    if (pathname === '/revalidate-shared' || pathname === '/revalidate-control') {
      const tag = pathname === '/revalidate-shared' ? 'revalidate-demo' : 'revalidate-control';
      const id = randomUUID().slice(0, 8);
      return new Response(
        `<!doctype html><html lang="en"><meta charset="utf-8"><title>Revalidation scope</title>
        <main data-isr-generation-id="${id}"><a href="/revalidate">← Revalidate</a>
        <h1>Cache-Tag · ${tag}</h1><p>Generation ID · <code>${id}</code></p></main></html>`,
        {
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'CDN-Cache-Control': 'public, max-age=60, stale-while-revalidate=120',
            'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=120',
            'Cache-Tag': tag,
          },
        }
      );
    }

    if (pathname === '/revalidate') {
      const initialData: InitialAppData = {
        pathname,
        page: {
          route: 'revalidate',
          generatedAt: new Date().toISOString(),
          generationId: randomUUID().slice(0, 8),
          ttlSeconds: 60,
          swrSeconds: 120,
          tag: 'revalidate-demo',
        },
      };
      return new Response(
        renderHtml(
          template,
          'Revalidate · ESA Native Vite SSR Hybrid Rendering Template',
          initialData
        ),
        {
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'CDN-Cache-Control': 'public, max-age=60, stale-while-revalidate=120',
            'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=120',
            'Cache-Tag': 'revalidate-demo',
          },
        }
      );
    }

    if (pathname === '/ssr') {
      const name = url.searchParams.get('name')?.trim() || '';
      const headers = INTERESTING_HEADERS.map((key) => ({
        name: key,
        value: request.headers.get(key) ?? '(not present)',
      }));
      const initialData: InitialAppData = {
        pathname,
        page: {
          route: 'ssr',
          renderedAt: new Date().toISOString(),
          requestId: randomUUID().slice(0, 12),
          name,
          url: url.href,
          nodeVersion: process.version,
          esaContext: {
            hostname: ctx?.hostname ?? url.host,
            protocol: ctx?.protocol ?? url.protocol.replace(':', ''),
            clientAddress: ctx?.clientAddress ?? request.headers.get('x-real-ip') ?? '127.0.0.1',
            traceId: ctx?.traceId ?? '(none)',
          },
          headers,
        },
      };
      return new Response(
        renderHtml(template, 'SSR · ESA Native Vite SSR Hybrid Rendering Template', initialData),
        {
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    if (pathname === '/streaming') {
      const shellStartMs = Date.now();
      const shellIso = new Date(shellStartMs).toISOString();
      const streamPromises: StreamStagePromises = {
        stage1: makeStage(1, '01', 300, shellStartMs),
        stage2: makeStage(2, '02', 900, shellStartMs),
        stage3: makeStage(3, '03', 1600, shellStartMs),
      };
      const baseData: InitialAppData = {
        pathname,
        page: { route: 'streaming', shellIso },
      };

      const reactStream = await renderToReadableStream(
        <App initialData={baseData} streamPromises={streamPromises} />,
        { signal: request.signal }
      );

      const titled = template.replace(
        '<!--ssr-title-->',
        'Streaming · ESA Native Vite SSR Hybrid Rendering Template'
      );
      const [beforeOutlet, afterOutlet = ''] = titled.split('<!--ssr-outlet-->');
      const [betweenOutletAndData, afterData = ''] = afterOutlet.split('<!--ssr-data-->');
      const encoder = new TextEncoder();

      const htmlStream = new ReadableStream<Uint8Array>({
        async start(controller) {
          controller.enqueue(encoder.encode(beforeOutlet));
          const reader = reactStream.getReader();
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) controller.enqueue(value);
            }
          } finally {
            reader.releaseLock();
          }
          const resolvedStages = await Promise.all([
            streamPromises.stage1,
            streamPromises.stage2,
            streamPromises.stage3,
          ]);
          const hydratedData: InitialAppData = {
            pathname,
            page: { route: 'streaming', shellIso, resolvedStages },
          };
          controller.enqueue(
            encoder.encode(
              betweenOutletAndData + escapeJsonForScript(hydratedData) + afterData
            )
          );
          controller.close();
        },
      });

      return new Response(htmlStream, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    }

    if (pathname === '/api-demo') {
      const initialData: InitialAppData = { pathname, page: { route: 'api-demo' } };
      return new Response(
        renderHtml(template, 'API Routes · ESA Native Vite SSR Hybrid Rendering Template', initialData),
        { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
    }

    if (pathname === '/actions') {
      const initialData: InitialAppData = {
        pathname,
        page: {
          route: 'actions',
          notes: parseNotesFromCookieHeader(request.headers.get('cookie')),
        },
      };
      return new Response(
        renderHtml(template, 'Actions · ESA Native Vite SSR Hybrid Rendering Template', initialData),
        {
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    const notFoundData: InitialAppData = {
      pathname,
      page: { route: 'not-found', pathname },
    };
    return new Response(
      renderHtml(template, '404 · ESA Native Vite SSR Hybrid Rendering Template', notFoundData),
      {
        status: 404,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }
    );
  },
};
