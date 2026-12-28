export interface DgProposalRecord {
  id: number;
  executor: string;
  submittedAt: number;
  scheduledAt: number;
  statusCode: number;
  status: string;
}

export interface DgSnapshot {
  generatedAt: string;
  chainId: number;
  rpcUrl: string;
  blockNumber: number;
  blockTimestamp: string;
  contracts: Record<string, string>;
  state: {
    effectiveStateCode: number;
    effectiveState: string;
    persistedStateCode: number;
    persistedState: string;
    persistedStateEnteredAt: number;
    vetoSignallingActivatedAt: number;
    rageQuitRound: number;
    vetoSignallingDuration: number;
    canSubmitProposal: boolean;
    canCancelAllPendingProposals: boolean;
  };
  escrow: {
    signallingEscrowAddress: string;
    rageQuitEscrowAddress: string;
    rageQuitSupportD16: string;
    totalStEthLockedShares: string;
    totalStEthClaimedEth: string;
    totalUnstEthUnfinalizedShares: string;
    totalUnstEthFinalizedEth: string;
  };
  tiebreaker: {
    isTie: boolean;
    committee: string;
    activationTimeout: number;
    sealableWithdrawalBlockers: string[];
  };
  params: Record<string, string>;
  proposalsCount: number;
  proposals: DgProposalRecord[];
}

export type ActiveTab = 'dg' | 'proposals' | 'lips' | 'timeline';

export interface AppFilterState {
  tab: ActiveTab;
  status: string;
  tag: string;
  q: string;
  lang: 'en' | 'vi';
}

export function readUrlState(search: string): AppFilterState {
  const params = new URLSearchParams(search);
  const rawTab = params.get('tab');
  const tab: ActiveTab =
    rawTab === 'dg' || rawTab === 'proposals' || rawTab === 'lips' || rawTab === 'timeline' ? rawTab : 'dg';
  return {
    tab,
    status: params.get('status') || 'all',
    tag: params.get('tag') || 'all',
    q: params.get('q') || '',
    lang: params.get('lang') === 'vi' ? 'vi' : 'en',
  };
}

export function writeUrlState(state: AppFilterState): string {
  const params = new URLSearchParams();
  if (state.tab !== 'dg') params.set('tab', state.tab);
  if (state.status !== 'all') params.set('status', state.status);
  if (state.tag !== 'all') params.set('tag', state.tag);
  if (state.q.trim()) params.set('q', state.q.trim());
  if (state.lang !== 'en') params.set('lang', state.lang);
  const str = params.toString();
  return str ? `?${str}` : '';
}

export function diffDgParams(
  baseline: Record<string, string>,
  current: Record<string, string>,
): Array<{ key: string; prev: string; next: string }> {
  const out: Array<{ key: string; prev: string; next: string }> = [];
  for (const [key, next] of Object.entries(current)) {
    const prev = baseline[key];
    if (prev !== undefined && prev !== next) {
      out.push({ key, prev, next });
    }
  }
  return out;
}
