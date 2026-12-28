import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyLipTags, detectLipStatusDiff, parseLipFile } from '../src/lib/lip-parser.ts';
import { fetchLiveDualGovernance } from '../src/lib/rpc.ts';
import { diffDgParams } from '../src/lib/url-state.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');
const PUBLIC_DATA_DIR = path.join(ROOT, 'public', 'data');

function fetchLipsFromGit() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lido-lips-'));
  try {
    execFileSync(
      'git',
      [
        'clone',
        '--depth=200',
        '--single-branch',
        '--branch',
        'develop',
        'https://github.com/lidofinance/lido-improvement-proposals.git',
        tmpDir,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );

    const headSha = execFileSync('git', ['-C', tmpDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    const headDate = execFileSync('git', ['-C', tmpDir, 'show', '-s', '--format=%cI', 'HEAD'], {
      encoding: 'utf8',
    }).trim();

    const lipsDir = path.join(tmpDir, 'LIPS');
    const files = fs
      .readdirSync(lipsDir)
      .filter((f) => /^lip-\d+\.md$/i.test(f))
      .sort((a, b) => Number(b.match(/\d+/)[0]) - Number(a.match(/\d+/)[0]));

    const lips = [];
    const titleByNum = new Map();
    for (const file of files) {
      const content = fs.readFileSync(path.join(lipsDir, file), 'utf8');
      const parsed = parseLipFile(file, content);
      if (parsed) {
        lips.push(parsed);
        titleByNum.set(parsed.number, parsed.title);
      }
    }

    const rawLog = execFileSync(
      'git',
      ['-C', tmpDir, 'log', '-n', '180', '--format=@@@%H|%cI|%s', '-p', '-U0', '--', 'LIPS/lip-*.md'],
      { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
    );

    const transitions = [];
    for (const block of rawLog.split('@@@').filter(Boolean)) {
      const nl = block.indexOf('\n');
      const header = nl === -1 ? block : block.slice(0, nl);
      const patch = nl === -1 ? '' : block.slice(nl + 1);
      const parts = header.split('|');
      const sha = parts[0]?.trim() || '';
      const date = parts[1]?.trim() || '';
      const message = parts.slice(2).join('|').trim();
      if (!sha || !patch) continue;

      for (const fileDiff of patch.split(/^diff --git /m).slice(1)) {
        const m = fileDiff.match(/b\/LIPS\/lip-(\d+)\.md/i);
        if (!m) continue;
        const num = Number(m[1]);
        const diff = detectLipStatusDiff(fileDiff);
        if (!diff) continue;
        transitions.push({
          lip: num,
          title: titleByNum.get(num) || `LIP-${num}`,
          date,
          commitSha: sha.slice(0, 7),
          commitUrl: `https://github.com/lidofinance/lido-improvement-proposals/commit/${sha}`,
          fromStatus: diff.fromStatus,
          toStatus: diff.toStatus,
          message,
        });
      }
    }

    const seen = new Set();
    const deduped = [];
    for (const tr of transitions) {
      const key = `${tr.lip}:${tr.commitSha}:${tr.toStatus}`;
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(tr);
    }

    return { headSha, headDate, lips, transitions: deduped.slice(0, 60) };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function fetchOpenPrs() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'lido-dg-watch/0.1',
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(
    'https://api.github.com/repos/lidofinance/lido-improvement-proposals/pulls?state=open&per_page=30',
    { headers, signal: AbortSignal.timeout(12000) },
  );
  if (!res.ok) {
    console.warn(`[LIPs] Open PR fetch HTTP ${res.status}`);
    return null;
  }
  const data = await res.json();
  if (!Array.isArray(data)) return null;
  return data.map((pr) => ({
    number: pr.number,
    title: String(pr.title || ''),
    author: String(pr.user?.login || 'unknown'),
    updatedAt: String(pr.updated_at || ''),
    url: String(pr.html_url || ''),
    draft: Boolean(pr.draft),
    tags: classifyLipTags(`${pr.title || ''}\n${pr.body || ''}`),
  }));
}

async function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(PUBLIC_DATA_DIR, { recursive: true });

  console.log('[1/3] Cloning lidofinance/lido-improvement-proposals (develop)...');
  const gitData = fetchLipsFromGit();
  console.log(`  -> Parsed ${gitData.lips.length} LIPs, ${gitData.transitions.length} transitions (HEAD ${gitData.headSha.slice(0, 7)})`);

  console.log('[2/3] Fetching open LIP PRs...');
  const prevLipsPath = path.join(DATA_DIR, 'lips-snapshot.json');
  let openPrs = await fetchOpenPrs();
  if (!openPrs && fs.existsSync(prevLipsPath)) {
    const prev = JSON.parse(fs.readFileSync(prevLipsPath, 'utf8'));
    openPrs = Array.isArray(prev.openPrs) ? prev.openPrs : [];
  }
  openPrs = openPrs || [];
  console.log(`  -> Found ${openPrs.length} open PRs`);

  const lipSnapshot = {
    generatedAt: new Date().toISOString(),
    repo: 'lidofinance/lido-improvement-proposals',
    branch: 'develop',
    headSha: gitData.headSha,
    headDate: gitData.headDate,
    totalCount: gitData.lips.length,
    lips: gitData.lips,
    transitions: gitData.transitions,
    openPrs,
  };

  console.log('[3/3] Querying live Ethereum mainnet Lido Dual Governance contracts...');
  const dgSnapshot = await fetchLiveDualGovernance();
  console.log(
    `  -> Block #${dgSnapshot.blockNumber} (${dgSnapshot.rpcUrl}) | State: ${dgSnapshot.state.effectiveState} | Proposals: ${dgSnapshot.proposalsCount} | Loaded: ${dgSnapshot.proposals.length}`,
  );

  const prevDgPath = path.join(DATA_DIR, 'dg-snapshot.json');
  const historyPath = path.join(DATA_DIR, 'dg-history.json');
  let history = { snapshotsChecked: 0, lastCheckedBlock: 0, events: [] };
  if (fs.existsSync(historyPath)) {
    try {
      history = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
    } catch {
      history = { snapshotsChecked: 0, lastCheckedBlock: 0, events: [] };
    }
  }
  if (fs.existsSync(prevDgPath)) {
    const prevDg = JSON.parse(fs.readFileSync(prevDgPath, 'utf8'));
    for (const d of diffDgParams(prevDg.params || {}, dgSnapshot.params)) {
      history.events.unshift({
        detectedAt: dgSnapshot.blockTimestamp,
        blockNumber: dgSnapshot.blockNumber,
        key: d.key,
        previousRaw: d.prev,
        currentRaw: d.next,
      });
    }
    history.events = history.events.slice(0, 100);
  }
  history.snapshotsChecked = (history.snapshotsChecked || 0) + 1;
  history.lastCheckedBlock = dgSnapshot.blockNumber;

  fs.writeFileSync(prevLipsPath, JSON.stringify(lipSnapshot, null, 2) + '\n', 'utf8');
  fs.writeFileSync(prevDgPath, JSON.stringify(dgSnapshot, null, 2) + '\n', 'utf8');
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(PUBLIC_DATA_DIR, 'lips.json'), JSON.stringify(lipSnapshot, null, 2) + '\n', 'utf8');
  fs.writeFileSync(
    path.join(PUBLIC_DATA_DIR, 'dg.json'),
    JSON.stringify({ ...dgSnapshot, history: history.events }, null, 2) + '\n',
    'utf8',
  );
  console.log('Done! Snapshots written to src/data/ and public/data/.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
