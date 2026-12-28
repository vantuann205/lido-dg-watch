import { formatEthAmount, formatPercentD16, formatTimestampIso } from '../lib/abi.ts';
import type { DgParamMeta } from '../lib/dg-registry.ts';
import { buildJsonDigest, buildMarkdownDigest, formatDgParam } from '../lib/digest.ts';
import { STRINGS } from '../lib/i18n.ts';
import type { LipRecord, LipSnapshot } from '../lib/lip-parser.ts';
import { fetchLiveDualGovernance } from '../lib/rpc.ts';
import { readUrlState, writeUrlState, type ActiveTab, type AppFilterState, type DgSnapshot } from '../lib/url-state.ts';

interface BootPayload {
  dg: DgSnapshot;
  lips: LipSnapshot;
  paramMeta: DgParamMeta[];
}

const bootEl = document.getElementById('boot-data');
if (!bootEl?.textContent) throw new Error('Missing boot-data payload');
const boot = JSON.parse(bootEl.textContent) as BootPayload;

let currentDg: DgSnapshot = boot.dg;
let currentMode: 'live' | 'snapshot' = 'snapshot';
let state: AppFilterState = readUrlState(window.location.search);
const lipByNum = new Map<number, LipRecord>(boot.lips.lips.map((l) => [l.number, l]));

const refreshBtn = document.getElementById('refresh-rpc-btn') as HTMLButtonElement;
const exportMdBtn = document.getElementById('export-md-btn') as HTMLButtonElement;
const exportJsonBtn = document.getElementById('export-json-btn') as HTMLButtonElement;
const langBtn = document.getElementById('lang-toggle') as HTMLButtonElement;
const themeBtn = document.getElementById('theme-toggle') as HTMLButtonElement;
const sourcePill = document.getElementById('source-pill') as HTMLElement;
const rpcHostEl = document.getElementById('rpc-host') as HTMLElement;
const metaBlockEl = document.getElementById('meta-block') as HTMLAnchorElement;
const metaTimeEl = document.getElementById('meta-time') as HTMLElement;
const searchInput = document.getElementById('filter-search') as HTMLInputElement;
const statusSelect = document.getElementById('filter-status') as HTMLSelectElement;
const tagSelect = document.getElementById('filter-tag') as HTMLSelectElement;
const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));
const panels: Record<ActiveTab, HTMLElement> = {
  dg: document.getElementById('panel-dg') as HTMLElement,
  proposals: document.getElementById('panel-proposals') as HTMLElement,
  lips: document.getElementById('panel-lips') as HTMLElement,
  timeline: document.getElementById('panel-timeline') as HTMLElement,
};
const drawerBackdrop = document.getElementById('detail-backdrop') as HTMLElement;
const drawerCloseBtn = document.getElementById('drawer-close') as HTMLButtonElement;
const toastEl = document.getElementById('toast') as HTMLElement;

let toastTimer: number | undefined;
function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2400);
}

function t(key: string): string {
  return STRINGS[state.lang][key] ?? STRINGS.en[key] ?? key;
}

function syncUrl(): void {
  window.history.replaceState(null, '', `${window.location.pathname}${writeUrlState(state)}`);
}

function badgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s === 'implemented' || s === 'executed') return 'badge-implemented';
  if (s === 'proposed' || s === 'approved' || s === 'scheduled') return 'badge-proposed';
  if (s === 'draft' || s === 'wip' || s === 'submitted') return 'badge-draft';
  if (s === 'cancelled' || s === 'withdrawn') return 'badge-cancelled';
  return 'badge-tag';
}

function updateStatusPill(mode: 'live' | 'snapshot' | 'error'): void {
  sourcePill.classList.remove('is-snapshot', 'is-error');
  if (mode === 'live') {
    sourcePill.textContent = t('sourceLive');
  } else if (mode === 'error') {
    sourcePill.classList.add('is-error');
    sourcePill.textContent = t('sourceError');
  } else {
    sourcePill.classList.add('is-snapshot');
    sourcePill.textContent = t('sourceSnapshot');
  }
}

function applyLanguage(): void {
  document.documentElement.lang = state.lang;
  langBtn.textContent = state.lang === 'en' ? 'VI' : 'EN';
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (!key) return;
    if (el.classList.contains('tab-btn')) {
      const tab = el.dataset.tab as ActiveTab;
      if (tab === 'dg') el.textContent = `${t(key)} (${boot.paramMeta.length})`;
      if (tab === 'proposals') el.textContent = `${t(key)} (${currentDg.proposalsCount})`;
      if (tab === 'lips') el.textContent = `${t(key)} (${boot.lips.totalCount})`;
      if (tab === 'timeline') el.textContent = `${t(key)} (${boot.lips.transitions.length + boot.lips.openPrs.length})`;
      return;
    }
    el.textContent = t(key);
  });
  searchInput.placeholder = t('searchPlaceholder');

  for (const meta of boot.paramMeta) {
    const row = document.querySelector<HTMLElement>(`#dg-tbody tr[data-param-key="${meta.key}"]`);
    if (!row) continue;
    const titleEl = row.querySelector<HTMLElement>('.param-title');
    const descEl = row.querySelector<HTMLElement>(`[data-param-desc="${meta.key}"]`);
    if (titleEl) titleEl.textContent = state.lang === 'vi' ? meta.labelVi : meta.labelEn;
    if (descEl) descEl.textContent = state.lang === 'vi' ? meta.descVi : meta.descEn;
  }
  updateStatusPill(currentMode);
}

function renderDgData(): void {
  rpcHostEl.textContent = new URL(currentDg.rpcUrl).hostname;
  metaBlockEl.textContent = `#${currentDg.blockNumber.toLocaleString('en-US')}`;
  metaBlockEl.href = `https://etherscan.io/block/${currentDg.blockNumber}`;
  metaTimeEl.textContent = currentDg.blockTimestamp.slice(0, 16).replace('T', ' ');

  const kpiState = document.getElementById('kpi-state') as HTMLElement;
  kpiState.textContent = currentDg.state.effectiveState;
  kpiState.className = `kpi-value ${currentDg.state.effectiveState === 'Normal' ? 'ok' : 'accent'}`;

  (document.getElementById('kpi-support') as HTMLElement).textContent = formatPercentD16(currentDg.escrow.rageQuitSupportD16);
  (document.getElementById('kpi-first-seal') as HTMLElement).textContent = formatPercentD16(currentDg.params.firstSealRageQuitSupport || '0');
  (document.getElementById('kpi-second-seal') as HTMLElement).textContent = formatPercentD16(currentDg.params.secondSealRageQuitSupport || '0');
  (document.getElementById('kpi-proposals') as HTMLElement).textContent = String(currentDg.proposalsCount);

  const supportPct = Number(BigInt(currentDg.escrow.rageQuitSupportD16 || '0')) / 1e16;
  const secondPct = Number(BigInt(currentDg.params.secondSealRageQuitSupport || '100000000000000000')) / 1e16;
  const width = Math.min(100, Math.max(0, secondPct > 0 ? (supportPct / secondPct) * 100 : 0));
  (document.getElementById('escrow-meter-fill') as HTMLElement).style.width = `${width}%`;

  const escrowStats = document.getElementById('escrow-stats') as HTMLElement;
  escrowStats.textContent = '';
  escrowStats.append(document.createTextNode(`${formatEthAmount(currentDg.escrow.totalStEthLockedShares)} stETH shares locked · Escrow `));
  const ea = document.createElement('a');
  ea.id = 'escrow-addr';
  ea.href = `https://etherscan.io/address/${currentDg.escrow.signallingEscrowAddress}`;
  ea.target = '_blank';
  ea.rel = 'noreferrer';
  ea.textContent = `${currentDg.escrow.signallingEscrowAddress.slice(0, 8)}...${currentDg.escrow.signallingEscrowAddress.slice(-6)}`;
  escrowStats.append(ea);

  for (const meta of boot.paramMeta) {
    const valEl = document.querySelector<HTMLElement>(`[data-param-val="${meta.key}"]`);
    if (valEl) valEl.textContent = formatDgParam(currentDg.params[meta.key] ?? '', meta.unit);
  }
  for (const [k, addr] of Object.entries(currentDg.contracts)) {
    const link = document.querySelector<HTMLAnchorElement>(`[data-contract-link="${k}"]`);
    if (link && addr) {
      link.textContent = addr;
      link.href = `https://etherscan.io/address/${addr}`;
    }
  }

  // Update proposals rows
  const tbody = document.getElementById('proposals-tbody') as HTMLElement;
  tbody.textContent = '';
  for (const p of currentDg.proposals) {
    const tr = document.createElement('tr');
    const tdId = document.createElement('td');
    tdId.className = 'mono';
    tdId.setAttribute('translate', 'no');
    tdId.style.fontWeight = '600';
    tdId.textContent = `#${p.id}`;

    const tdSt = document.createElement('td');
    const sp = document.createElement('span');
    sp.className = `badge ${badgeClass(p.status)}`;
    sp.setAttribute('translate', 'no');
    sp.textContent = p.status;
    tdSt.append(sp);

    const tdSub = document.createElement('td');
    tdSub.className = 'mono';
    tdSub.setAttribute('translate', 'no');
    tdSub.style.fontSize = '0.78rem';
    tdSub.style.color = 'var(--ink-muted)';
    tdSub.textContent = formatTimestampIso(p.submittedAt);

    const tdSch = document.createElement('td');
    tdSch.className = 'mono';
    tdSch.setAttribute('translate', 'no');
    tdSch.style.fontSize = '0.78rem';
    tdSch.style.color = 'var(--ink-muted)';
    tdSch.textContent = p.scheduledAt > 0 ? formatTimestampIso(p.scheduledAt) : '—';

    const tdExec = document.createElement('td');
    const exLink = document.createElement('a');
    exLink.className = 'mono';
    exLink.setAttribute('translate', 'no');
    exLink.style.fontSize = '0.76rem';
    exLink.href = `https://etherscan.io/address/${p.executor}`;
    exLink.target = '_blank';
    exLink.rel = 'noreferrer';
    exLink.textContent = p.executor;
    tdExec.append(exLink);

    tr.append(tdId, tdSt, tdSub, tdSch, tdExec);
    tbody.append(tr);
  }
}

function applyTab(): void {
  tabButtons.forEach((btn) => {
    const active = btn.dataset.tab === state.tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  (Object.keys(panels) as ActiveTab[]).forEach((k) => {
    panels[k].classList.toggle('active', k === state.tab);
  });
  statusSelect.style.display = state.tab === 'lips' ? '' : 'none';
  tagSelect.style.display = state.tab === 'lips' || state.tab === 'timeline' ? '' : 'none';
}

function applyFilters(): void {
  const q = state.q.trim().toLowerCase();

  let dgShown = 0;
  document.querySelectorAll<HTMLElement>('#dg-tbody tr').forEach((row) => {
    const match = !q || (row.textContent?.toLowerCase() || '').includes(q);
    row.style.display = match ? '' : 'none';
    if (match) dgShown++;
  });
  (document.getElementById('dg-empty') as HTMLElement).style.display = dgShown === 0 ? '' : 'none';

  let propShown = 0;
  document.querySelectorAll<HTMLElement>('#proposals-tbody tr').forEach((row) => {
    const match = !q || (row.textContent?.toLowerCase() || '').includes(q);
    row.style.display = match ? '' : 'none';
    if (match) propShown++;
  });
  (document.getElementById('proposals-empty') as HTMLElement).style.display = propShown === 0 ? '' : 'none';

  let lipShown = 0;
  document.querySelectorAll<HTMLElement>('#lips-tbody tr').forEach((row) => {
    const st = row.dataset.status || '';
    const tags = (row.dataset.tags || '').split(',').filter(Boolean);
    const match =
      (state.status === 'all' || st === state.status) &&
      (state.tag === 'all' || tags.includes(state.tag)) &&
      (!q || (row.textContent?.toLowerCase() || '').includes(q));
    row.style.display = match ? '' : 'none';
    if (match) lipShown++;
  });
  (document.getElementById('lips-empty') as HTMLElement).style.display = lipShown === 0 ? '' : 'none';

  document.querySelectorAll<HTMLElement>('#transitions-list .event-item').forEach((card) => {
    const rec = lipByNum.get(Number(card.dataset.trLip || 0));
    const tags = rec?.tags ?? [];
    const match = (state.tag === 'all' || tags.includes(state.tag as never)) && (!q || (card.textContent?.toLowerCase() || '').includes(q));
    card.style.display = match ? '' : 'none';
  });
  document.querySelectorAll<HTMLElement>('#prs-list .event-item').forEach((card) => {
    const tags = (card.dataset.prTags || '').split(',').filter(Boolean);
    const match = (state.tag === 'all' || tags.includes(state.tag)) && (!q || (card.textContent?.toLowerCase() || '').includes(q));
    card.style.display = match ? '' : 'none';
  });
}

function openLipDrawer(lipNum: number): void {
  const rec = lipByNum.get(lipNum);
  if (!rec) return;
  (document.getElementById('drawer-eyebrow') as HTMLElement).textContent = `LIP-${rec.number}${rec.created ? ` · ${rec.created}` : ''}`;
  (document.getElementById('drawer-title') as HTMLElement).textContent = rec.title;
  (document.getElementById('drawer-summary') as HTMLElement).textContent = rec.summary || '—';
  (document.getElementById('drawer-authors') as HTMLElement).textContent = rec.author;

  const badges = document.getElementById('drawer-badges') as HTMLElement;
  badges.textContent = '';
  const st = document.createElement('span');
  st.className = `badge ${badgeClass(rec.status)}`;
  st.textContent = rec.status;
  badges.append(st);
  for (const tag of rec.tags) {
    const b = document.createElement('span');
    b.className = 'badge badge-tag';
    b.textContent = tag;
    badges.append(b);
  }

  const links = document.getElementById('drawer-links') as HTMLElement;
  links.textContent = '';
  const mk = (label: string, href: string) => {
    const a = document.createElement('a');
    a.className = 'btn';
    a.href = href;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.textContent = label;
    return a;
  };
  links.append(mk('GitHub LIP', rec.githubUrl));
  if (rec.discussionsTo) links.append(mk('research.lido.fi', rec.discussionsTo));
  drawerBackdrop.classList.add('open');
}

function closeDrawer(): void {
  drawerBackdrop.classList.remove('open');
}

function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`${t('copyDigestOk')}: ${filename}`);
}

async function runLiveRefresh(): Promise<void> {
  refreshBtn.disabled = true;
  refreshBtn.textContent = t('refreshing');
  try {
    currentDg = await fetchLiveDualGovernance();
    currentMode = 'live';
    renderDgData();
    updateStatusPill('live');
    applyFilters();
  } catch {
    updateStatusPill('error');
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = t('refreshBtn');
  }
}

searchInput.value = state.q;
statusSelect.value = state.status;
tagSelect.value = state.tag;
applyLanguage();
applyTab();
applyFilters();

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    state.tab = btn.dataset.tab as ActiveTab;
    applyTab();
    applyFilters();
    syncUrl();
  });
});
searchInput.addEventListener('input', () => {
  state.q = searchInput.value;
  applyFilters();
  syncUrl();
});
statusSelect.addEventListener('change', () => {
  state.status = statusSelect.value;
  applyFilters();
  syncUrl();
});
tagSelect.addEventListener('change', () => {
  state.tag = tagSelect.value;
  applyFilters();
  syncUrl();
});
langBtn.addEventListener('click', () => {
  state.lang = state.lang === 'en' ? 'vi' : 'en';
  applyLanguage();
  syncUrl();
});
themeBtn.addEventListener('click', () => {
  const isDark = document.documentElement.classList.toggle('dark');
  try { localStorage.setItem('lido-dg-theme', isDark ? 'dark' : 'light'); } catch {}
});
refreshBtn.addEventListener('click', () => void runLiveRefresh());
exportMdBtn.addEventListener('click', () =>
  downloadFile(`lido-dg-digest-${new Date().toISOString().slice(0, 10)}.md`, buildMarkdownDigest(currentDg, boot.lips, currentMode), 'text/markdown;charset=utf-8'),
);
exportJsonBtn.addEventListener('click', () =>
  downloadFile(`lido-dg-digest-${new Date().toISOString().slice(0, 10)}.json`, buildJsonDigest(currentDg, boot.lips, currentMode), 'application/json;charset=utf-8'),
);
document.querySelectorAll<HTMLElement>('#lips-tbody tr[data-lip-num]').forEach((row) => {
  row.addEventListener('click', () => {
    const n = Number(row.dataset.lipNum);
    if (Number.isFinite(n)) openLipDrawer(n);
  });
});
drawerCloseBtn.addEventListener('click', closeDrawer);
drawerBackdrop.addEventListener('click', (e) => {
  if (e.target === drawerBackdrop) closeDrawer();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDrawer();
  else if (e.key === '/' && document.activeElement !== searchInput && !drawerBackdrop.classList.contains('open')) {
    e.preventDefault();
    searchInput.focus();
  }
});

void runLiveRefresh();
