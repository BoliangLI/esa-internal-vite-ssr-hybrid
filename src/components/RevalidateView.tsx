import { useState } from 'react';
import { ElapsedClock } from './ElapsedClock';
import { IsrHeadersInspector } from './IsrHeadersInspector';
import { useLocale } from '../i18n/LocaleProvider';

const DEMO_TAG = 'revalidate-demo';
const DEMO_PATH = '/revalidate';

export interface RevalidatePageData {
  route: 'revalidate';
  generatedAt: string;
  generationId: string;
  ttlSeconds: number;
  swrSeconds: number;
  tag: string;
}

interface ActionRecord {
  id: number;
  label: string;
  endpoint: string;
  status: number;
  ok: boolean;
  latencyMs: number;
  at: string;
  payload: unknown;
}

export function RevalidateView({ data }: { data: RevalidatePageData }) {
  const { locale } = useLocale();
  const isZh = locale === 'zh';

  const [token, setToken] = useState('local-purge-token');
  const [autoProbe, setAutoProbe] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [logs, setLogs] = useState<ActionRecord[]>([]);

  const latest = logs[0] ?? null;

  async function triggerRevalidate(
    key: string,
    label: string,
    endpoint: string,
    body: Record<string, unknown>,
    extraHeaders: Record<string, string> = {}
  ) {
    setBusyKey(key);
    const start = performance.now();
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'omit',
        headers: {
          'Content-Type': 'application/json',
          ...extraHeaders,
        },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      let payload: unknown = text;
      try {
        payload = JSON.parse(text);
      } catch {
        // keep text
      }
      setLogs((prev) =>
        [
          {
            id: (prev[0]?.id ?? 0) + 1,
            label,
            endpoint,
            status: res.status,
            ok: res.ok,
            latencyMs: Math.round(performance.now() - start),
            at: new Date().toISOString(),
            payload,
          },
          ...prev,
        ].slice(0, 12)
      );
      if (res.ok && autoProbe) {
        window.dispatchEvent(new Event('esa-isr-probe'));
      }
    } catch (err) {
      setLogs((prev) =>
        [
          {
            id: (prev[0]?.id ?? 0) + 1,
            label,
            endpoint,
            status: 0,
            ok: false,
            latencyMs: Math.round(performance.now() - start),
            at: new Date().toISOString(),
            payload: { error: err instanceof Error ? err.message : String(err) },
          },
          ...prev,
        ].slice(0, 12)
      );
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-8">
      <header className="border-t-2 border-[var(--ink)] pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xs border border-orange-200 bg-orange-50 px-2 py-0.5 font-mono text-[11px] font-medium text-orange-800">
            ISR · 60s TTL · On-Demand Revalidate
          </span>
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            CDN-Cache-Control: public, max-age=60, stale-while-revalidate=120 · Cache-Tag: revalidate-demo
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)]">
          {isZh ? '按需缓存刷新测试 (原生 Vite SSR)' : 'On-Demand Cache Revalidation (Native Vite SSR)'}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
          {isZh
            ? '当前路由在 src/entry-server.tsx 中返回 60 秒 ISR 响应头与 Cache-Tag: revalidate-demo。点击下方按钮测试原生 Vite SSR 支持的全部刷新方式：@alicloud-esa/functions 与 POST /__esa_revalidate。'
            : 'This route returns 60s ISR headers and Cache-Tag: revalidate-demo in src/entry-server.tsx. Trigger all supported Native Vite SSR invalidation methods below: @alicloud-esa/functions and POST /__esa_revalidate.'}
        </p>
      </header>

      <section
        className="grid gap-4 sm:grid-cols-3"
        data-isr-generated-at={data.generatedAt}
        data-isr-generation-id={data.generationId}
      >
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {isZh ? '缓存快照时间 (UTC)' : 'Cached Snapshot (UTC)'}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--ink)]">
            {data.generatedAt}
          </div>
        </div>
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {isZh ? '快照生成 ID' : 'Generation ID'}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--accent)]">
            {data.generationId}
          </div>
        </div>
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {isZh ? '缓存策略' : 'Cache Policy'}
          </div>
          <div className="mt-1.5 font-mono text-xs font-semibold text-[var(--ink)]">
            60s TTL · 120s SWR · tag: {data.tag}
          </div>
        </div>
      </section>

      <ElapsedClock
        generatedAt={data.generatedAt}
        headingKey="isr.windowTitle"
        elapsedLabelKey="isr.elapsedAge"
        stateLabelKey="isr.cacheState"
        ttlSeconds={data.ttlSeconds}
      />

      <section className="rounded-sm border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
          <div>
            <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {isZh
                ? '按需刷新控制台（覆盖原生 Vite SSR 全部刷新方式）'
                : 'On-Demand Revalidation Workbench (All Native Vite SSR Methods)'}
            </h2>
            <p className="mt-1 mb-0 text-xs text-[var(--ink-secondary)]">
              {isZh
                ? '开启自动探测后，触发任一刷新方式即可在下方看到新快照 ID 与 Age 重置。'
                : 'With auto-probe enabled, triggering any invalidation method immediately probes the new Snapshot ID and refreshed Age.'}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-xs text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={autoProbe}
                onChange={(e) => setAutoProbe(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              {isZh ? '刷新后自动探测' : 'Auto-probe'}
            </label>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="cursor-pointer rounded-sm border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--ink)]"
            >
              {isZh ? '刷新当前页面' : 'Reload Page'}
            </button>
          </div>
        </div>

        <div className="grid gap-4 p-5 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-sm border border-[var(--border)] bg-[var(--bg)] p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-xs border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-800">
                  1 · @alicloud-esa/functions
                </span>
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  POST /api/revalidate/functions
                </span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {isZh
                  ? '在 src/entry-server.tsx Web Fetch 处理器中调用 revalidateByTag / revalidateByPath 主动清理 PCG L2 缓存。'
                  : 'Calls revalidateByTag / revalidateByPath inside src/entry-server.tsx Web Fetch handler to purge PCG L2.'}
              </p>
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void triggerRevalidate(
                    'fn-tag',
                    "@alicloud-esa/functions · revalidateByTag('revalidate-demo')",
                    '/api/revalidate/functions',
                    { mode: 'tag', tag: DEMO_TAG }
                  )
                }
                className="w-full cursor-pointer rounded-sm bg-emerald-700 px-3 py-2 text-left font-mono text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {busyKey === 'fn-tag' ? '...' : `revalidateByTag('${DEMO_TAG}')`}
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void triggerRevalidate(
                    'fn-path',
                    "@alicloud-esa/functions · revalidateByPath('/revalidate')",
                    '/api/revalidate/functions',
                    { mode: 'path', path: DEMO_PATH }
                  )
                }
                className="w-full cursor-pointer rounded-sm border border-emerald-200 bg-emerald-50 px-3 py-2 text-left font-mono text-xs font-medium text-emerald-900 transition-colors hover:border-emerald-400 disabled:opacity-50"
              >
                {busyKey === 'fn-path' ? '...' : `revalidateByPath('${DEMO_PATH}')`}
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-sm border border-[var(--border)] bg-[var(--bg)] p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-xs border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-800">
                  2 · POST /__esa_revalidate
                </span>
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  Built-in Endpoint
                </span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {isZh
                  ? '直接请求 esa-pcg-cli Vite 运行时挂载的 POST /__esa_revalidate 端点，携带 x-revalidate-token 请求头。'
                  : 'Directly calls the POST /__esa_revalidate endpoint mounted by the ESA Vite runtime with x-revalidate-token.'}
              </p>
              <label className="mt-3 block">
                <span className="block font-mono text-[11px] text-[var(--ink-muted)]">
                  x-revalidate-token (ESA_REVALIDATE_TOKEN)
                </span>
                <input
                  type="text"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                />
              </label>
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void triggerRevalidate(
                    'ep-tag',
                    "POST /__esa_revalidate · { tags: ['revalidate-demo'] }",
                    '/__esa_revalidate',
                    { tags: [DEMO_TAG] },
                    { 'x-revalidate-token': token }
                  )
                }
                className="w-full cursor-pointer rounded-sm bg-[var(--ink)] px-3 py-2 text-left font-mono text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {busyKey === 'ep-tag' ? '...' : `POST /__esa_revalidate { tags: ['${DEMO_TAG}'] }`}
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void triggerRevalidate(
                    'ep-path',
                    "POST /__esa_revalidate · { paths: ['/revalidate'] }",
                    '/__esa_revalidate',
                    { paths: [DEMO_PATH] },
                    { 'x-revalidate-token': token }
                  )
                }
                className="w-full cursor-pointer rounded-sm border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left font-mono text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--ink)] disabled:opacity-50"
              >
                {busyKey === 'ep-path' ? '...' : `POST /__esa_revalidate { paths: ['${DEMO_PATH}'] }`}
              </button>
            </div>
          </div>
        </div>

        {latest && (
          <div className="border-t border-[var(--border)] px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                <span
                  className={`rounded-xs border px-1.5 py-0.5 text-[11px] font-semibold ${
                    latest.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-red-200 bg-red-50 text-red-800'
                  }`}
                >
                  HTTP {latest.status || 'ERR'}
                </span>
                <strong className="text-[var(--ink)]">{latest.label}</strong>
                <span className="text-[var(--ink-muted)]">
                  ({latest.endpoint} · {latest.latencyMs} ms)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLogs([])}
                className="cursor-pointer font-mono text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                {isZh ? '清空日志' : 'Clear log'}
              </button>
            </div>
            <pre className="mt-2.5 mb-0 overflow-x-auto rounded-sm border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px] leading-relaxed text-[var(--ink)]">
              {JSON.stringify(latest.payload, null, 2)}
            </pre>
            {logs.length > 1 && (
              <div className="mt-3 space-y-1 font-mono text-[11px] text-[var(--ink-muted)]">
                {logs.slice(1).map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center gap-2">
                    <span>#{item.id}</span>
                    <span>{item.at.slice(11, 23)}</span>
                    <span className={item.ok ? 'text-emerald-700' : 'text-red-700'}>
                      {item.status || 'ERR'}
                    </span>
                    <span className="text-[var(--ink-secondary)]">{item.label}</span>
                    <span>{item.latencyMs} ms</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <IsrHeadersInspector />
    </div>
  );
}
