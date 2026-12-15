import { useEffect, useRef } from 'react';
import { useLocale } from '../i18n/LocaleProvider';
import { mountRefresh, HOOK, SDK } from './refreshDemo';

export interface RevalidatePageData {
  route: 'revalidate';
  generatedAt: string;
  generationId: string;
  ttlSeconds: number;
  swrSeconds: number;
  tag: string;
}

export function RevalidateView({ data }: { data: RevalidatePageData }) {
  const { locale } = useLocale();
  const isZh = locale === 'zh';
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (panel.current) return mountRefresh(panel.current);
  }, []);
  return (
    <section ref={panel} className="space-y-6" data-isr-generation-id={data.generationId} data-isr-generated-at={data.generatedAt}>
      <header className="border-t-2 border-[var(--ink)] pt-5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{isZh ? '按需刷新' : 'On-demand revalidation'}</h1>
          <span className="rounded-xs border border-orange-200 bg-orange-50 px-2 py-0.5 font-mono text-xs text-orange-800">ISR · 60s</span>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">{isZh ? '任选一种方式，按 URL 或 Tag 刷新当前页面。页面重新生成后，生成 ID 会自动更新。' : 'Refresh this page by URL or tag. The generation ID changes when the page is rebuilt.'}</p>
      </header>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-[var(--border)] bg-[var(--border)] sm:grid-cols-4">
        <div className="min-w-0 bg-[var(--surface)] p-4">
          <dt className="text-xs text-[var(--ink-muted)]">URL</dt>
          <dd className="mt-1.5 break-all font-mono text-sm font-medium">/revalidate</dd>
        </div>
        <div className="min-w-0 bg-[var(--surface)] p-4">
          <dt className="text-xs text-[var(--ink-muted)]">Tag</dt>
          <dd className="mt-1.5 break-all font-mono text-sm font-medium">revalidate-demo</dd>
        </div>
        <div className="bg-[var(--surface)] p-4">
          <dt className="text-xs text-[var(--ink-muted)]">{isZh ? '生成 ID' : 'Generation ID'}</dt>
          <dd data-current-id="" className="mt-1.5 font-mono text-sm font-semibold text-[var(--accent)]">{data.generationId}</dd>
        </div>
        <div className="bg-[var(--surface)] p-4">
          <dt className="text-xs text-[var(--ink-muted)]">Age</dt>
          <dd data-age="" className="mt-1.5 font-mono text-sm font-semibold">—</dd>
        </div>
      </dl>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <article data-method="sdk" className="flex min-w-0 flex-col rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="self-start rounded-xs border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-xs font-medium text-emerald-800">1 · @alicloud-esa/functions</h2>
          <div className="mt-4 min-h-[4.5rem]">
            <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">{isZh ? '在服务端调用 ESA SDK，刷新当前页面的缓存。' : 'Call the ESA SDK from server code to refresh this page.'}</p>
          </div>
          <div className="mt-4 grid gap-2.5">
            <button type="button" value="path" className="cursor-pointer rounded-sm border border-emerald-700 bg-emerald-700 px-3 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50">{isZh ? '按 URL 刷新' : 'Refresh by URL'}</button>
            <button type="button" value="tag" className="cursor-pointer rounded-sm border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-medium text-emerald-900 hover:bg-emerald-100 disabled:opacity-50">{isZh ? '按 Tag 刷新' : 'Refresh by Tag'}</button>
          </div>
          <p className="mt-3 text-sm text-[var(--ink-secondary)] empty:hidden" role="status" aria-live="polite"></p>
          <details className="mt-4 border-t border-[var(--border)] pt-3 text-xs text-[var(--ink-secondary)]">
            <summary className="cursor-pointer">{isZh ? '查看服务端代码' : 'Server code'}</summary>
            <pre className="mt-3 whitespace-pre-wrap [overflow-wrap:anywhere] rounded-sm bg-[var(--bg)] p-2.5 font-mono leading-relaxed text-[var(--ink)]">{SDK}</pre>
          </details>
        </article>
        <article data-method="webhook" className="flex min-w-0 flex-col rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="self-start rounded-xs border border-violet-200 bg-violet-50 px-2 py-1 font-mono text-xs font-medium text-violet-800">2 · Webhook</h2>
          <div className="mt-4 min-h-[4.5rem]">
            <label className="block text-xs text-[var(--ink-secondary)]">x-revalidate-token
              <input type="password" autoComplete="off" placeholder="ESA_REVALIDATE_TOKEN" className="mt-1.5 block w-full min-w-0 rounded-sm border border-[var(--border)] bg-white px-2.5 py-2 font-mono text-xs text-[var(--ink)] focus:border-violet-600" />
            </label>
          </div>
          <div className="mt-4 grid gap-2.5">
            <button type="button" value="path" className="cursor-pointer rounded-sm border border-violet-700 bg-violet-700 px-3 py-2.5 text-sm font-medium text-white hover:bg-violet-800 disabled:opacity-50">{isZh ? '按 URL 刷新' : 'Refresh by URL'}</button>
            <button type="button" value="tag" className="cursor-pointer rounded-sm border border-violet-200 bg-violet-50 px-3 py-2.5 text-sm font-medium text-violet-900 hover:bg-violet-100 disabled:opacity-50">{isZh ? '按 Tag 刷新' : 'Refresh by Tag'}</button>
          </div>
          <p className="mt-3 text-sm text-[var(--ink-secondary)] empty:hidden" role="status" aria-live="polite"></p>
          <details className="mt-4 border-t border-[var(--border)] pt-3 text-xs text-[var(--ink-secondary)]">
            <summary className="cursor-pointer">{isZh ? '查看请求示例' : 'Request example'}</summary>
            <pre className="mt-3 whitespace-pre-wrap [overflow-wrap:anywhere] rounded-sm bg-[var(--bg)] p-2.5 font-mono leading-relaxed text-[var(--ink)]">{HOOK}</pre>
          </details>
        </article>
      </div>
    </section>
  );
}
