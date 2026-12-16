// Always read the same public URL. A cache-busting query would test a different entry.
async function readSnapshot(signal: AbortSignal, path = '/revalidate') {
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', signal });
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  const page = doc.querySelector<HTMLElement>('[data-isr-generation-id]');
  if (!response.ok || !page?.dataset.isrGenerationId) {
    throw new Error('Cannot read the cached page');
  }
  const age = response.headers.get('age');
  return { id: page.dataset.isrGenerationId, age: age && /^\d+$/.test(age) ? age + 's' : '—' };
}

export function mountRefresh(root: HTMLElement) {
  const controller = new AbortController();
  const { signal } = controller;
  const token = root.querySelector('input')!;
  const buttons = root.querySelectorAll('button');
  const cards = root.querySelectorAll<HTMLElement>('[data-method]');
  const currentId = root.querySelector('[data-current-id]')!;
  const currentAge = root.querySelector('[data-age]')!;
  const text = (en: string, zh: string) => document.documentElement.lang.startsWith('zh') ? zh : en;

  // Sample the two comparison pages only during a manual refresh.
  const paths = ['/revalidate-shared', '/revalidate-control'];
  const scope = document.createElement('section');
  scope.className = 'rounded-sm border border-[var(--border)] p-4 space-y-3';
  scope.dataset.refreshScope = '';
  const note = document.createElement('p');
  note.className = 'text-sm text-[var(--ink-secondary)]';
  const rows = paths.map(path => {
    const row = document.createElement('div');
    row.className = 'flex flex-wrap items-center justify-between gap-2 font-mono text-sm';
    const link = document.createElement('a');
    link.href = path;
    link.className = 'underline underline-offset-4';
    link.textContent = path;
    const ids = document.createElement('span');
    ids.textContent = '—';
    row.append(link, ids);
    scope.append(row);
    return ids;
  });
  scope.prepend(note);
  root.append(scope);
  function describeScope() {
    note.textContent = text(
      'URL refresh changes only this page. Tag refresh also changes /revalidate-shared. The control should stay unchanged within 60s.',
      '按 URL 只更新当前页。按 Tag 还会更新同标签页 /revalidate-shared。60 秒缓存期内，对照页应保持不变。'
    );
  }
  describeScope();
  const language = new MutationObserver(describeScope);
  language.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  function readPeers() {
    return Promise.all(paths.map(path => readSnapshot(signal, path).catch(() => null)));
  }

  // Public demo value only. Never embed a deployment secret here.
  token.defaultValue = 'local-purge-token';

  async function checkPage(requestSignal = signal) {
    const snapshot = await readSnapshot(requestSignal);
    if (!requestSignal.aborted) {
      currentId.textContent = snapshot.id;
      currentAge.textContent = snapshot.age;
    }
    return snapshot.id;
  }

  // A manual refresh owns the snapshot until its verification loop finishes.
  let refreshing = false;
  let idleRequest: AbortController | undefined;
  async function poll() {
    if (document.hidden || refreshing || idleRequest || signal.aborted) return;
    const request = new AbortController();
    idleRequest = request;
    try {
      await checkPage(request.signal);
    } catch {
      // Keep the last snapshot and retry on the next tick.
    } finally {
      if (idleRequest === request) idleRequest = undefined;
    }
  }

  function cancelPoll() {
    idleRequest?.abort();
    idleRequest = undefined;
  }

  const timer = window.setInterval(poll, 2000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelPoll();
    else void poll();
  }, { signal });
  void poll();

  async function refresh(card: HTMLElement, mode: 'path' | 'tag') {
    const method = card.dataset.method;
    const status = card.querySelector('[role="status"]')!;
    cards.forEach(item => { item.querySelector('[role="status"]')!.textContent = ''; });
    const webhook = method === 'webhook';
    if (webhook && !token.value.trim()) {
      status.textContent = text('Enter the Webhook token.', '请输入 Webhook 令牌。');
      token.focus();
      return;
    }
    refreshing = true;
    cancelPoll();
    token.disabled = true;
    buttons.forEach(button => { button.disabled = true; });
    let submitted = false;
    try {
      status.textContent = text('Checking the current ID…', '正在读取当前生成 ID…');
      rows.forEach(row => { row.textContent = '…'; });
      const started = performance.now();
      const [before, peers] = await Promise.all([checkPage(), readPeers()]);
      rows.forEach((row, i) => { row.textContent = peers[i]?.id ?? '—'; });
      const payload = mode === 'path' ? { paths: ['/revalidate'] } : { tags: ['revalidate-demo'] };
      const headers = new Headers({ 'Content-Type': 'application/json' });
      if (webhook) headers.set('x-revalidate-token', token.value.trim());
      const response = await fetch(webhook ? '/__esa_revalidate' : '/api/revalidate/functions', {
        method: 'POST', credentials: 'same-origin', redirect: 'error', headers, signal,
        body: JSON.stringify(webhook ? payload : { mode }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !(webhook ? result?.revalidated : result?.ok)) {
        status.textContent = webhook && response.status === 404
          ? text('Configure ESA_REVALIDATE_TOKEN on the server.', '请在服务端配置 ESA_REVALIDATE_TOKEN。')
          : webhook && response.status === 401
            ? text('Invalid Webhook token.', 'Webhook 令牌不正确。')
            : text('Refresh failed', '刷新失败') + ' · HTTP ' + response.status;
        return;
      }
      submitted = true;
      status.textContent = text('Submitted. Checking the page…', '已提交，正在复查页面…');
      for (let i = 0; i < 12; i++) {
        await new Promise(resolve => setTimeout(resolve, 1500));
        if (signal.aborted) return;
        const after = await checkPage();
        if (after === before && i < 11) continue;

        // A tag purge can reach the shared page after the main page. Its first
        // stale response may also be the request that starts regeneration.
        const latest = await readPeers();
        if (signal.aborted) return;
        const sharedPending = mode === 'tag' && peers[0] &&
          (!latest[0] || latest[0].id === peers[0].id);
        if (sharedPending && i < 11) {
          status.textContent = text('Checking the shared page…', '正在复查同标签页…');
          continue;
        }

        const elapsed = (performance.now() - started) / 1000;
        rows.forEach((row, index) => {
          const from = peers[index];
          const to = latest[index];
          if (!from || !to) {
            row.textContent = text('Unavailable', '读取失败');
            return;
          }
          const changed = from.id !== to.id;
          const expected = index === 0 && mode === 'tag';
          const expired = changed && parseInt(from.age, 10) + elapsed >= 60;
          const verdict = expired
            ? text(' · TTL elapsed', ' · 已跨过缓存有效期')
            : changed === expected ? ' ✓' : text(' · Unexpected', ' · 与预期不符');
          row.textContent = from.id + ' → ' + to.id + verdict;
        });
        if (after === before) {
          status.textContent = text('Submitted. ID unchanged during verification.', '已提交，复查期间生成 ID 未变化。');
        } else if (mode === 'tag' && (!peers[0] || sharedPending)) {
          status.textContent = text('Page updated. Shared page update not confirmed.', '当前页已更新，未确认同标签页更新。');
        } else {
          status.textContent = text('Page updated', '页面已更新') + ' · ' + before + ' → ' + after;
        }
        return;
      }
    } catch {
      if (!signal.aborted) status.textContent = submitted
        ? text('Submitted, but verification failed.', '已提交，但复查页面失败。')
        : text('Request failed. Check the network.', '请求失败，请检查网络。');
    } finally {
      refreshing = false;
      token.disabled = false;
      buttons.forEach(button => { button.disabled = false; });
    }
  }

  cards.forEach(card => {
    card.querySelectorAll('button').forEach(button => {
      button.addEventListener('click', () => refresh(card, button.value === 'path' ? 'path' : 'tag'), { signal });
    });
  });
  return () => {
    language.disconnect();
    scope.remove();
    window.clearInterval(timer);
    cancelPoll();
    controller.abort();
  };
}

export const SDK = `import { revalidateByPath, revalidateByTag } from '@alicloud-esa/functions';

// URL
await revalidateByPath('/revalidate');

// Tag
await revalidateByTag('revalidate-demo');`;

export const HOOK = `POST /__esa_revalidate
Content-Type: application/json
x-revalidate-token: <ESA_REVALIDATE_TOKEN>

// URL
{"paths":["/revalidate"]}

// Tag
{"tags":["revalidate-demo"]}`;
