import { useEffect, useState } from 'react';
import { useLocale } from '../i18n/LocaleProvider';
import type { MessageKey } from '../i18n/messages';

interface ElapsedClockProps {
  generatedAt: string;
  headingKey: MessageKey;
  elapsedLabelKey: MessageKey;
  stateLabelKey: MessageKey;
  ttlSeconds?: number;
  staticStateKey?: MessageKey;
}

export function ElapsedClock({
  generatedAt,
  headingKey,
  elapsedLabelKey,
  stateLabelKey,
  ttlSeconds,
  staticStateKey,
}: ElapsedClockProps) {
  const { t } = useLocale();
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const generatedMs = Date.parse(generatedAt);
  const elapsed =
    nowMs !== null && !Number.isNaN(generatedMs)
      ? Math.max(0, Math.floor((nowMs - generatedMs) / 1000))
      : null;
  const progressPct =
    ttlSeconds && elapsed !== null ? Math.min(100, Math.round((elapsed / ttlSeconds) * 100)) : 0;
  const isExpired = Boolean(ttlSeconds && elapsed !== null && elapsed >= ttlSeconds);

  return (
    <section className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
          {t(headingKey)}
        </span>
        <span className="font-mono text-xs text-[var(--ink-secondary)]">
          {nowMs !== null ? new Date(nowMs).toISOString() : t('common.synchronizing')}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <div>
          <div className="text-xs text-[var(--ink-muted)]">{t(elapsedLabelKey)}</div>
          <div className="mt-0.5 font-mono text-xl font-semibold text-[var(--ink)]">
            {elapsed !== null ? t('common.secondsShort', { seconds: elapsed }) : '--'}
          </div>
        </div>
        <div>
          <div className="text-xs text-[var(--ink-muted)]">{t(stateLabelKey)}</div>
          <div className="mt-0.5 font-mono text-sm font-medium text-[var(--ink)]">
            {ttlSeconds ? (
              elapsed === null ? (
                t('isr.initialWindow')
              ) : isExpired ? (
                t('isr.statusExpired', { elapsed, ttl: ttlSeconds })
              ) : (
                t('isr.statusFresh', { elapsed, ttl: ttlSeconds })
              )
            ) : staticStateKey ? (
              t(staticStateKey)
            ) : null}
          </div>
        </div>
      </div>

      {ttlSeconds ? (
        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-xs bg-[var(--surface-subtle)]">
          <div
            className={`h-full transition-all duration-500 ${isExpired ? 'bg-amber-600' : 'bg-[var(--accent)]'}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      ) : null}
    </section>
  );
}
