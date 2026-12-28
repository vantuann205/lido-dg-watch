import type { LipStakeholderTag } from './dg-registry.ts';

export interface LipRecord {
  number: number;
  filename: string;
  title: string;
  status: string;
  author: string;
  created: string | null;
  discussionsTo: string | null;
  summary: string;
  tags: LipStakeholderTag[];
  url: string;
  githubUrl: string;
}

export interface LipTransition {
  lip: number;
  title: string;
  date: string;
  commitSha: string;
  commitUrl: string;
  fromStatus: string | null;
  toStatus: string;
  message: string;
}

export interface LipPullRequest {
  number: number;
  title: string;
  author: string;
  updatedAt: string;
  url: string;
  draft: boolean;
  tags: LipStakeholderTag[];
}

export interface LipSnapshot {
  generatedAt: string;
  repo: string;
  branch: string;
  headSha: string;
  headDate: string;
  totalCount: number;
  lips: LipRecord[];
  transitions: LipTransition[];
  openPrs: LipPullRequest[];
}

export function stripQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function parseFrontmatter(markdown: string): { meta: Record<string, string>; body: string } {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return { meta: {}, body: normalized };
  const meta: Record<string, string> = {};
  for (const line of match[1].split('\n')) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    meta[key] = stripQuotes(line.slice(colon + 1));
  }
  return { meta, body: match[2] };
}

export function extractSummary(body: string, maxLen = 300): string {
  const m = body.match(/##\s+(?:Simple Summary|Abstract)\s*\n+([\s\S]*?)(?:\n##\s+|$)/i);
  const raw = m ? m[1] : body.split(/\n{2,}/)[0] || '';
  const cleaned = raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[`*_>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length <= maxLen ? cleaned : `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

export function normalizeLipStatus(raw: string | undefined): string {
  const val = (raw ?? 'Draft').trim();
  const l = val.toLowerCase();
  if (l.startsWith('implemented')) return 'Implemented';
  if (l.startsWith('approved')) return 'Approved';
  if (l.startsWith('proposed') || l.startsWith('review')) return 'Proposed';
  if (l.startsWith('draft')) return 'Draft';
  if (l.startsWith('withdrawn') || l.startsWith('rejected')) return 'Withdrawn';
  if (l.startsWith('deferred') || l.startsWith('stagnant')) return 'Deferred';
  if (l.startsWith('superseded')) return 'Superseded';
  return val;
}

export function classifyLipTags(text: string): LipStakeholderTag[] {
  const t = text.toLowerCase();
  const tags = new Set<LipStakeholderTag>();
  if (/\bsteth\b|\bwsteth\b|rebasing|liquid stak/.test(t)) tags.add('stETH');
  if (/dual governance|rage quit|veto|timelock|tiebreaker|escrow|reseal/.test(t)) tags.add('DualGov');
  if (/\bcsm\b|community staking|permissionless|bond curve|stvault/.test(t)) tags.add('CSM');
  if (/\bldo\b|aragon|dao\s+vote|trp|treasury|lego/.test(t)) tags.add('LDO');
  if (/node operator|staking router|curated|dvt|obol|ssv|validator/.test(t)) tags.add('NodeOps');
  if (/easy\s*track|evm\s*script|motion/.test(t)) tags.add('EasyTrack');
  if (/oracle|accounting oracle|frame|sanit|report/.test(t)) tags.add('Oracle');
  if (/security|audit|emergency|gate\s*seal|pause|slash|penalt/.test(t)) tags.add('Security');
  if (/withdrawal|unsteth|exit|queue|validator exit|eip-7002|triggerable/.test(t)) tags.add('Withdrawals');
  if (tags.size === 0) tags.add('LDO');
  return Array.from(tags);
}

export function parseLipFile(filename: string, content: string): LipRecord | null {
  const { meta, body } = parseFrontmatter(content);
  const numMatch = filename.match(/lip-(\d+)\.md$/i);
  const num = Number(meta.lip || (numMatch ? numMatch[1] : NaN));
  if (!Number.isFinite(num)) return null;

  const title = meta.title || filename.replace(/\.md$/i, '');
  const summary = extractSummary(body);
  const disc = meta['discussions-to'] && /^https?:\/\//i.test(meta['discussions-to'].trim())
    ? meta['discussions-to'].trim()
    : null;

  return {
    number: num,
    filename,
    title,
    status: normalizeLipStatus(meta.status),
    author: meta.author || 'Lido Contributors',
    created: meta.created && /^\d{4}-\d{2}-\d{2}/.test(meta.created) ? meta.created.slice(0, 10) : null,
    discussionsTo: disc,
    summary,
    tags: classifyLipTags(`${title}\n${summary}`),
    url: `https://github.com/lidofinance/lido-improvement-proposals/blob/develop/LIPS/${filename}`,
    githubUrl: `https://github.com/lidofinance/lido-improvement-proposals/blob/develop/LIPS/${filename}`,
  };
}

export function detectLipStatusDiff(patchText: string): { fromStatus: string | null; toStatus: string } | null {
  const lines = patchText.replace(/\r\n/g, '\n').split('\n');
  let removed: string | null = null;
  let added: string | null = null;
  for (const line of lines) {
    if (line.startsWith('---') || line.startsWith('+++')) continue;
    const rem = line.match(/^-\s*status\s*:\s*(.+)$/i);
    if (rem && removed === null) removed = normalizeLipStatus(stripQuotes(rem[1]));
    const add = line.match(/^\+\s*status\s*:\s*(.+)$/i);
    if (add && added === null) added = normalizeLipStatus(stripQuotes(add[1]));
  }
  if (!added) return null;
  if (removed && removed === added) return null;
  return { fromStatus: removed, toStatus: added };
}
