import { Suspense, use, useState, type FormEvent } from 'react';
import { ElapsedClock } from './components/ElapsedClock';
import { IsrHeadersInspector } from './components/IsrHeadersInspector';
import { RevalidateView } from './components/RevalidateView';
import { SiteHeader } from './components/SiteHeader';
import { LocaleProvider, useLocale } from './i18n/LocaleProvider';
import type { MessageKey } from './i18n/messages';
import type { NoteEntry } from './notes';
import type { InitialAppData, PageData, StreamStageResult } from './types';

export interface StreamStagePromises {
  stage1: Promise<StreamStageResult>;
  stage2: Promise<StreamStageResult>;
  stage3: Promise<StreamStageResult>;
}

const ROUTES: Array<{
  path: string;
  modeKey: MessageKey;
  badgeClass: string;
  directive: string;
  summaryKey: MessageKey;
}> = [
  {
    path: '/ssg',
    modeKey: 'overview.route.ssg.mode',
    badgeClass: 'bg-stone-100 text-stone-700 border-stone-200',
    directive: 'Vite define + immutable cache',
    summaryKey: 'overview.route.ssg.summary',
  },
  {
    path: '/isr',
    modeKey: 'overview.route.isr.mode',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    directive: 'CDN-Cache-Control + Cache-Tag',
    summaryKey: 'overview.route.isr.summary',
  },
  {
    path: '/revalidate',
    modeKey: 'overview.route.revalidate.mode',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    directive: '@alicloud-esa/functions + /__esa_revalidate',
    summaryKey: 'overview.route.revalidate.summary',
  },
  {
    path: '/ssr',
    modeKey: 'overview.route.ssr.mode',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    directive: 'renderToString + EdgeContext',
    summaryKey: 'overview.route.ssr.summary',
  },
  {
    path: '/streaming',
    modeKey: 'overview.route.streaming.mode',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    directive: 'renderToReadableStream + <Suspense>',
    summaryKey: 'overview.route.streaming.summary',
  },
  {
    path: '/api-demo',
    modeKey: 'overview.route.api.mode',
    badgeClass: 'bg-zinc-100 text-zinc-800 border-zinc-200',
    directive: 'Web Fetch (/api/time, /api/echo)',
    summaryKey: 'overview.route.api.summary',
  },
  {
    path: '/actions',
    modeKey: 'overview.route.actions.mode',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    directive: 'POST /api/notes + HttpOnly Cookie',
    summaryKey: 'overview.route.actions.summary',
  },
];

const ISR_SNIPPET = `// src/entry-server.tsx
return new Response(html, {
  headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'CDN-Cache-Control': 'public, max-age=10, stale-while-revalidate=60',
    'Cache-Control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=60',
    'Cache-Tag': 'isr-demo',
  },
});`;

function Footer() {
  const { t } = useLocale();
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 px-5 py-5 text-xs text-[var(--ink-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p className="m-0">{t('footer.left')}</p>
        <p className="m-0 font-mono">{t('footer.right')}</p>
      </div>
    </footer>
  );
}

function OverviewView({ data }: { data: Extract<PageData, { route: 'overview' }> }) {
  const { t } = useLocale();
  const [probing, setProbing] = useState(false);
  const [probeOutput, setProbeOutput] = useState<string | null>(null);
  const [probeLatency, setProbeLatency] = useState<number | null>(null);

  async function runQuickProbe() {
    setProbing(true);
    const start = performance.now();
    try {
      const res = await fetch('/api/time', { cache: 'no-store' });
      const json = await res.json();
      setProbeLatency(Math.round(performance.now() - start));
      setProbeOutput(JSON.stringify({ status: res.status, body: json }, null, 2));
    } catch (err) {
      setProbeOutput(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setProbing(false);
    }
  }

  return (
    <div className="space-y-10">
      <section className="border-t-2 border-[var(--ink)] pt-6">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[var(--ink-muted)]">
          <span>{t('overview.eyebrowLeft')}</span>
          <span aria-hidden="true">/</span>
          <span>{t('overview.eyebrowRight')}</span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-3xl">
          {t('overview.title')}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)]">
          {t('overview.description')}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--border)] pt-4 font-mono text-xs text-[var(--ink-muted)]">
          <span>{t('overview.metaIndexMode')}</span>
          <span>
            {t('overview.metaBuilt')} {data.builtAt}
          </span>
          <span>{t('overview.metaFramework')}</span>
        </div>
      </section>

      <section aria-labelledby="matrix-heading">
        <div className="mb-3 flex items-baseline justify-between">
          <h2
            id="matrix-heading"
            className="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]"
          >
            {t('overview.matrixHeading')}
          </h2>
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            {t('overview.routesCount', { count: ROUTES.length })}
          </span>
        </div>

        <div className="overflow-hidden rounded-sm border border-[var(--border)] bg-[var(--surface)]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  <th className="px-4 py-3">{t('overview.colRoute')}</th>
                  <th className="px-4 py-3">{t('overview.colMode')}</th>
                  <th className="px-4 py-3">{t('overview.colConfig')}</th>
                  <th className="px-4 py-3">{t('overview.colBehavior')}</th>
                  <th className="px-4 py-3 text-right">{t('overview.colInspect')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {ROUTES.map((route) => (
                  <tr key={route.path} className="transition-colors hover:bg-[var(--bg)]">
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-[var(--ink)]">
                      {route.path}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span
                        className={`inline-block rounded-xs border px-2 py-0.5 font-mono text-[11px] font-medium ${route.badgeClass}`}
                      >
                        {t(route.modeKey)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-[var(--ink-secondary)]">
                      {route.directive}
                    </td>
                    <td className="px-4 py-3.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {t(route.summaryKey)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <a
                        href={route.path}
                        className="font-mono text-xs font-medium text-[var(--accent)] no-underline hover:underline"
                      >
                        {t('common.open')}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {t('overview.probeHeading')}
            </h2>
            <p className="mt-1 mb-0 text-xs text-[var(--ink-secondary)]">
              {t('overview.probeSubtitle')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {probeLatency !== null && (
              <span className="font-mono text-xs text-[var(--ink-muted)]">{probeLatency} ms</span>
            )}
            <button
              type="button"
              disabled={probing}
              onClick={() => void runQuickProbe()}
              className="inline-flex cursor-pointer items-center justify-center rounded-sm bg-[var(--accent)] px-3 py-1.5 font-mono text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {probing ? t('overview.probeRunning') : t('overview.probeButton')}
            </button>
          </div>
        </div>
        {probeOutput && (
          <pre className="mt-4 mb-0 overflow-x-auto rounded-xs border border-[var(--border)] bg-[var(--bg)] p-3.5 font-mono text-xs text-[var(--ink)]">
            {probeOutput}
          </pre>
        )}
      </section>
    </div>
  );
}

function SsgView({ data }: { data: Extract<PageData, { route: 'ssg' }> }) {
  const { t } = useLocale();
  return (
    <div className="space-y-8">
      <header className="border-t-2 border-[var(--ink)] pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xs border border-stone-200 bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-medium text-stone-700">
            {t('ssg.badge')}
          </span>
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            Vite define + CDN-Cache-Control: immutable
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)]">
          {t('ssg.title')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)]">
          {t('ssg.description')}
        </p>
      </header>

      <section
        className="grid gap-4 sm:grid-cols-3"
        data-ssg-built-at={data.builtAt}
        data-ssg-build-id={data.buildId}
      >
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {t('ssg.builtAt')}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--ink)]">
            {data.builtAt}
          </div>
        </div>
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {t('ssg.buildId')}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--ink)]">
            {data.buildId}
          </div>
        </div>
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {t('ssg.cachePolicy')}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--ink)]">
            {t('ssg.cachePolicyValue')}
          </div>
        </div>
      </section>

      <ElapsedClock
        generatedAt={data.builtAt}
        headingKey="ssg.clockHeading"
        elapsedLabelKey="ssg.elapsedAge"
        stateLabelKey="ssg.stateLabel"
        staticStateKey="ssg.stateValue"
      />

      <section className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          {t('ssg.verifyHeading')}
        </h2>
        <p className="mt-2 mb-0 text-sm leading-relaxed text-[var(--ink-secondary)]">
          {t('ssg.verifyBody')}
        </p>
      </section>
    </div>
  );
}

function IsrView({ data }: { data: Extract<PageData, { route: 'isr' }> }) {
  const { t } = useLocale();
  return (
    <div className="space-y-8">
      <header className="border-t-2 border-[var(--ink)] pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xs border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-800">
            {t('isr.badge')}
          </span>
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            CDN-Cache-Control: public, max-age=10, stale-while-revalidate=60 · Cache-Tag: isr-demo
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)]">
          {t('isr.title')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)]">
          {t('isr.description')}
        </p>
      </header>

      <section
        className="grid gap-4 sm:grid-cols-3"
        data-isr-generated-at={data.generatedAt}
        data-isr-generation-id={data.generationId}
      >
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {t('isr.cachedSnapshot')}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--ink)]">
            {data.generatedAt}
          </div>
        </div>
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {t('isr.generationId')}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--ink)]">
            {data.generationId}
          </div>
        </div>
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {t('isr.sharedCacheTtl')}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--ink)]">
            {t('isr.sharedCacheTtlValue')}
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

      <IsrHeadersInspector />

      <section className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          {t('isr.headersHeading')}
        </h2>
        <pre className="mt-3 mb-0 overflow-x-auto rounded-xs border border-[var(--border)] bg-[var(--bg)] p-3.5 font-mono text-xs text-[var(--ink)]">
          {ISR_SNIPPET}
        </pre>
        <p className="mt-4 mb-0 text-xs leading-relaxed text-[var(--ink-muted)]">
          {t('isr.headersNote')}
        </p>
      </section>
    </div>
  );
}

function SsrView({ data }: { data: Extract<PageData, { route: 'ssr' }> }) {
  const { t } = useLocale();
  return (
    <div className="space-y-8">
      <header className="border-t-2 border-[var(--ink)] pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xs border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-800">
            {t('ssr.badge')}
          </span>
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            src/entry-server.tsx · renderToString
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)]">
          {t('ssr.title')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)]">
          {t('ssr.description')}
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-3" data-ssr-request-id={data.requestId}>
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {t('ssr.renderedAt')}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--ink)]">
            {data.renderedAt}
          </div>
        </div>
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {t('ssr.requestId')}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--ink)]">
            {data.requestId}
          </div>
        </div>
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {t('ssr.clientIp')}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--ink)]">
            {data.esaContext.clientAddress}
          </div>
        </div>
      </section>

      <section className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          {t('ssr.queryHeading')}
        </h2>
        <form method="get" action="/ssr" className="mt-3 flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <label htmlFor="ssr-name" className="block text-xs font-medium text-[var(--ink-secondary)]">
              {t('ssr.queryLabel')}
            </label>
            <input
              id="ssr-name"
              name="name"
              type="text"
              defaultValue={data.name}
              placeholder={t('ssr.queryPlaceholder')}
              className="mt-1.5 w-full rounded-sm border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex cursor-pointer items-center justify-center rounded-sm bg-[var(--accent)] px-4 py-2 font-mono text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            {t('ssr.queryApply')}
          </button>
        </form>
        {data.name && (
          <p className="mt-3 mb-0 rounded-xs border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 font-mono text-xs text-[var(--accent)]">
            {t('ssr.queryGreeting', { name: data.name })}
          </p>
        )}
      </section>

      <section className="rounded-sm border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] px-5 py-3">
          <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {t('ssr.platformHeading')}
          </h2>
        </div>
        <div className="divide-y divide-[var(--border)] font-mono text-xs">
          <div className="grid gap-1 px-5 py-2.5 sm:grid-cols-12 sm:gap-4">
            <div className="text-[var(--ink-muted)] sm:col-span-3">runtime</div>
            <div className="text-[var(--ink)] sm:col-span-9">Node {data.nodeVersion}</div>
          </div>
          <div className="grid gap-1 px-5 py-2.5 sm:grid-cols-12 sm:gap-4">
            <div className="text-[var(--ink-muted)] sm:col-span-3">request.url</div>
            <div className="break-all text-[var(--ink)] sm:col-span-9">{data.url}</div>
          </div>
          <div className="grid gap-1 px-5 py-2.5 sm:grid-cols-12 sm:gap-4">
            <div className="text-[var(--ink-muted)] sm:col-span-3">ctx.hostname</div>
            <div className="text-[var(--ink)] sm:col-span-9">{data.esaContext.hostname}</div>
          </div>
          <div className="grid gap-1 px-5 py-2.5 sm:grid-cols-12 sm:gap-4">
            <div className="text-[var(--ink-muted)] sm:col-span-3">ctx.protocol</div>
            <div className="text-[var(--ink)] sm:col-span-9">{data.esaContext.protocol}</div>
          </div>
        </div>
      </section>

      <section className="rounded-sm border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] px-5 py-3">
          <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {t('ssr.headersHeading')}
          </h2>
        </div>
        <div className="divide-y divide-[var(--border)] font-mono text-xs">
          {data.headers.map((h) => (
            <div key={h.name} className="grid gap-1 px-5 py-2.5 sm:grid-cols-12 sm:gap-4">
              <div className="text-[var(--ink-muted)] sm:col-span-3">{h.name}</div>
              <div className="break-all text-[var(--ink)] sm:col-span-9">{h.value}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function StageSkeleton({
  stageNumber,
  stageIndex,
  expectedMs,
}: {
  stageNumber: string;
  stageIndex: number;
  expectedMs: number;
}) {
  const { t } = useLocale();
  return (
    <div className="rounded-sm border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-5">
      <div className="flex items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs text-[var(--ink-muted)]">{stageNumber}</span>
          <span className="text-sm font-medium text-[var(--ink-secondary)]">
            {t('streaming.stageTitle', { index: stageIndex })}
          </span>
        </div>
        <span className="font-mono text-xs text-[var(--ink-muted)]">
          {t('streaming.stageLoading', { ms: expectedMs })}
        </span>
      </div>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        <div className="skeleton-bar h-8 rounded-xs" />
        <div className="skeleton-bar h-8 rounded-xs" />
        <div className="skeleton-bar h-8 rounded-xs" />
      </div>
    </div>
  );
}

function StageCard({ resolved }: { resolved: StreamStageResult }) {
  const { t } = useLocale();
  return (
    <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-semibold text-emerald-700">
            {resolved.stageNumber}
          </span>
          <h2 className="m-0 text-sm font-semibold text-[var(--ink)]">
            {t('streaming.stageTitle', { index: resolved.stageIndex })}
          </h2>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs">
          <span className="text-[var(--ink-muted)]">{resolved.completedAt}</span>
          <span className="rounded-xs border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800">
            +{resolved.elapsedMs} ms
          </span>
        </div>
      </div>

      <dl className="mt-4 mb-0 grid gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {t('streaming.rowBoundary')}
          </dt>
          <dd className="mt-1 ml-0 font-mono text-xs font-medium text-[var(--ink)]">
            {resolved.boundary}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {t('streaming.rowDelay')}
          </dt>
          <dd className="mt-1 ml-0 font-mono text-xs font-medium text-[var(--ink)]">
            {resolved.delayMs} ms
          </dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {t('streaming.rowRuntime')}
          </dt>
          <dd className="mt-1 ml-0 font-mono text-xs font-medium text-[var(--ink)]">
            {resolved.runtime}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function SuspendedStage({ promise }: { promise: Promise<StreamStageResult> }) {
  const resolved = use(promise);
  return <StageCard resolved={resolved} />;
}

function StreamingView({
  data,
  streamPromises,
}: {
  data: Extract<PageData, { route: 'streaming' }>;
  streamPromises?: StreamStagePromises;
}) {
  const { t } = useLocale();
  const stageConfigs = [
    { num: '01', idx: 1, delayMs: 300, promise: streamPromises?.stage1, resolved: data.resolvedStages?.[0] },
    { num: '02', idx: 2, delayMs: 900, promise: streamPromises?.stage2, resolved: data.resolvedStages?.[1] },
    { num: '03', idx: 3, delayMs: 1600, promise: streamPromises?.stage3, resolved: data.resolvedStages?.[2] },
  ];

  return (
    <div className="space-y-8">
      <header className="border-t-2 border-[var(--ink)] pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xs border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-800">
            {t('streaming.badge')}
          </span>
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            {t('streaming.directive')}
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)]">
          {t('streaming.title')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)]">
          {t('streaming.descriptionPrefix')}
          <code className="rounded-xs bg-[var(--surface-subtle)] px-1 py-0.5 font-mono text-xs">
            {data.shellIso}
          </code>
          {t('streaming.descriptionSuffix')}
        </p>
      </header>

      <div className="space-y-4">
        {stageConfigs.map((stage) => (
          <Suspense
            key={stage.num}
            fallback={
              <StageSkeleton
                stageNumber={stage.num}
                stageIndex={stage.idx}
                expectedMs={stage.delayMs}
              />
            }
          >
            {stage.promise ? (
              <SuspendedStage promise={stage.promise} />
            ) : stage.resolved ? (
              <StageCard resolved={stage.resolved} />
            ) : null}
          </Suspense>
        ))}
      </div>
    </div>
  );
}

function ApiDemoView() {
  const { t } = useLocale();
  const [getLoading, setGetLoading] = useState(false);
  const [getResult, setGetResult] = useState<{ status: number; body: string } | null>(null);
  const [postMessage, setPostMessage] = useState('Hello from ESA Native Vite SSR API');
  const [postLoading, setPostLoading] = useState(false);
  const [postResult, setPostResult] = useState<{ status: number; body: string } | null>(null);

  async function callTime() {
    setGetLoading(true);
    try {
      const res = await fetch('/api/time', { cache: 'no-store' });
      const json = await res.json();
      setGetResult({ status: res.status, body: JSON.stringify(json, null, 2) });
    } catch (err) {
      setGetResult({ status: 0, body: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setGetLoading(false);
    }
  }

  async function callEcho(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPostLoading(true);
    try {
      const res = await fetch('/api/echo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: postMessage }),
      });
      const json = await res.json();
      setPostResult({ status: res.status, body: JSON.stringify(json, null, 2) });
    } catch (err) {
      setPostResult({ status: 0, body: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setPostLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <header className="border-t-2 border-[var(--ink)] pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xs border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-800">
            {t('api.badge')}
          </span>
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            GET /api/time · POST /api/echo
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)]">
          {t('api.title')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)]">
          {t('api.description')}
        </p>
      </header>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="m-0 font-mono text-sm font-semibold text-[var(--ink)]">
            {t('api.getHeading')}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
            {t('api.getDesc')}
          </p>
          <button
            type="button"
            disabled={getLoading}
            onClick={() => void callTime()}
            className="mt-3 inline-flex cursor-pointer items-center justify-center rounded-sm bg-[var(--accent)] px-3.5 py-2 font-mono text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            {getLoading ? t('common.loading') : t('api.getButton')}
          </button>

          {getResult && (
            <div className="mt-4 space-y-2">
              <div className="font-mono text-xs text-[var(--ink-muted)]">
                {t('api.responseStatus')}:{' '}
                <strong className="text-[var(--ink)]">{getResult.status}</strong>
              </div>
              <pre className="m-0 overflow-x-auto rounded-xs border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs text-[var(--ink)]">
                {getResult.body}
              </pre>
            </div>
          )}
        </div>

        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="m-0 font-mono text-sm font-semibold text-[var(--ink)]">
            {t('api.postHeading')}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
            {t('api.postDesc')}
          </p>
          <form onSubmit={callEcho} className="mt-3 space-y-3">
            <div>
              <label htmlFor="echo-msg" className="block text-xs font-medium text-[var(--ink-secondary)]">
                {t('api.postLabel')}
              </label>
              <input
                id="echo-msg"
                type="text"
                value={postMessage}
                onChange={(e) => setPostMessage(e.target.value)}
                placeholder={t('api.postPlaceholder')}
                className="mt-1.5 w-full rounded-sm border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={postLoading}
              className="inline-flex cursor-pointer items-center justify-center rounded-sm bg-[var(--accent)] px-3.5 py-2 font-mono text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {postLoading ? t('common.loading') : t('api.postButton')}
            </button>
          </form>

          {postResult && (
            <div className="mt-4 space-y-2">
              <div className="font-mono text-xs text-[var(--ink-muted)]">
                {t('api.responseStatus')}:{' '}
                <strong className="text-[var(--ink)]">{postResult.status}</strong>
              </div>
              <pre className="m-0 overflow-x-auto rounded-xs border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs text-[var(--ink)]">
                {postResult.body}
              </pre>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function ActionsView({ data }: { data: Extract<PageData, { route: 'actions' }> }) {
  const { t } = useLocale();
  const [notes, setNotes] = useState<NoteEntry[]>(data.notes);
  const [author, setAuthor] = useState('ESA Engineer');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<
    | { kind: 'add'; id: string }
    | { kind: 'clear' }
    | { kind: 'error'; message: string }
    | null
  >(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intent: 'add', author, message }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        savedId?: string;
        notes?: NoteEntry[];
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'error', message: json.error || 'Failed to save note.' });
      } else {
        setNotes(json.notes ?? []);
        setMessage('');
        setFeedback({ kind: 'add', id: json.savedId || '' });
      }
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClear() {
    setSubmitting(true);
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intent: 'clear' }),
      });
      if (res.ok) {
        setNotes([]);
        setFeedback({ kind: 'clear' });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      <header className="border-t-2 border-[var(--ink)] pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xs border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-medium text-indigo-800">
            {t('actions.badge')}
          </span>
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            {t('actions.directive')}
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)]">
          {t('actions.title')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)]">
          {t('actions.description')}
        </p>
      </header>

      {feedback?.kind === 'error' && (
        <div className="rounded-sm border border-red-200 bg-red-50 px-4 py-3 font-mono text-xs text-red-700">
          {feedback.message}
        </div>
      )}
      {feedback?.kind === 'add' && (
        <div className="rounded-sm border border-emerald-200 bg-emerald-50 px-4 py-3 font-mono text-xs text-emerald-800">
          {t('actions.savedBanner', { id: feedback.id })}
        </div>
      )}
      {feedback?.kind === 'clear' && (
        <div className="rounded-sm border border-amber-200 bg-amber-50 px-4 py-3 font-mono text-xs text-amber-800">
          {t('actions.clearedBanner')}
        </div>
      )}

      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-5">
          <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {t('actions.formHeading')}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label htmlFor="note-author" className="block text-xs font-medium text-[var(--ink-secondary)]">
                {t('actions.authorLabel')}
              </label>
              <input
                id="note-author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder={t('actions.authorPlaceholder')}
                className="mt-1.5 w-full rounded-sm border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="note-message" className="block text-xs font-medium text-[var(--ink-secondary)]">
                {t('actions.messageLabel')}
              </label>
              <textarea
                id="note-message"
                rows={3}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('actions.messagePlaceholder')}
                className="mt-1.5 w-full rounded-sm border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full cursor-pointer items-center justify-center rounded-sm bg-[var(--accent)] px-4 py-2 font-mono text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {submitting ? t('actions.submitting') : t('actions.submitButton')}
            </button>
          </form>
        </div>

        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
            <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {t('actions.listHeading', { count: notes.length })}
            </h2>
            {notes.length > 0 && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleClear()}
                className="cursor-pointer rounded-sm border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-[11px] text-[var(--ink-secondary)] transition-colors hover:border-[var(--ink)] hover:text-[var(--ink)]"
              >
                {t('actions.clearButton')}
              </button>
            )}
          </div>

          {notes.length === 0 ? (
            <p className="mt-4 mb-0 text-xs leading-relaxed text-[var(--ink-muted)]">
              {t('actions.empty')}
            </p>
          ) : (
            <ul className="mt-4 mb-0 list-none space-y-3 p-0">
              {notes.map((note) => (
                <li
                  key={note.id}
                  className="rounded-sm border border-[var(--border)] bg-[var(--bg)] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--ink-muted)]">
                    <span>
                      <strong className="text-[var(--ink)]">{note.author}</strong> · #{note.id}
                    </span>
                    <span>{note.createdAt}</span>
                  </div>
                  <p className="mt-1.5 mb-0 text-sm text-[var(--ink)]">{note.message}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

export function App({
  initialData,
  streamPromises,
}: {
  initialData: InitialAppData;
  streamPromises?: StreamStagePromises;
}) {
  const { page, pathname } = initialData;
  return (
    <LocaleProvider>
      <SiteHeader pathname={pathname} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10 sm:px-8 sm:py-12">
        {page.route === 'overview' && <OverviewView data={page} />}
        {page.route === 'ssg' && <SsgView data={page} />}
        {page.route === 'isr' && <IsrView data={page} />}
        {page.route === 'revalidate' && <RevalidateView data={page} />}
        {page.route === 'ssr' && <SsrView data={page} />}
        {page.route === 'streaming' && (
          <StreamingView data={page} streamPromises={streamPromises} />
        )}
        {page.route === 'api-demo' && <ApiDemoView />}
        {page.route === 'actions' && <ActionsView data={page} />}
        {page.route === 'not-found' && (
          <div className="mx-auto max-w-2xl py-16">
            <h1 className="text-xl font-semibold text-[var(--ink)]">404 Not Found</h1>
            <p className="mt-2 font-mono text-xs text-[var(--ink-secondary)]">
              No route matches {page.pathname}
            </p>
          </div>
        )}
      </main>
      <Footer />
    </LocaleProvider>
  );
}
