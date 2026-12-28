import {
  decodeAddressWord,
  decodeBoolWord,
  decodeDynamicAddressArray,
  decodeUintWord,
  encodeUintArgCall,
  encodeZeroArgCall,
  isZeroAddress,
} from './abi.ts';
import {
  DG_STATE_NAMES,
  LIDO_DG_CONTRACTS,
  PROPOSAL_STATUS_NAMES,
  PUBLIC_MAINNET_RPCS,
} from './dg-registry.ts';
import type { DgProposalRecord, DgSnapshot } from './url-state.ts';

interface RpcResponseItem {
  id: number;
  result?: string | { number?: string; timestamp?: string };
  error?: { message?: string };
}

async function rpcBatch(rpcUrl: string, requests: unknown[]): Promise<Map<number, RpcResponseItem>> {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(requests),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${rpcUrl}`);
  const json = (await res.json()) as unknown;
  if (!Array.isArray(json)) throw new Error(`Malformed RPC payload from ${rpcUrl}`);
  const map = new Map<number, RpcResponseItem>();
  for (const item of json as RpcResponseItem[]) {
    if (typeof item?.id === 'number') map.set(item.id, item);
  }
  return map;
}

function requireHex(map: Map<number, RpcResponseItem>, id: number, label: string): string {
  const item = map.get(id);
  if (!item || item.error || typeof item.result !== 'string') {
    throw new Error(`RPC failed for ${label}: ${item?.error?.message || 'missing result'}`);
  }
  return item.result;
}

export async function fetchLiveDualGovernance(
  rpcs: readonly string[] = PUBLIC_MAINNET_RPCS,
): Promise<DgSnapshot> {
  let lastErr: unknown;
  for (const rpcUrl of rpcs) {
    try {
      // Stage 1: block header + DualGovernance & Timelock discovery
      const s1 = await rpcBatch(rpcUrl, [
        { jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] },
        { jsonrpc: '2.0', id: 2, method: 'eth_getBlockByNumber', params: ['latest', false] },
        { jsonrpc: '2.0', id: 10, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.dualGovernance, 'getStateDetails()'), 'latest'] },
        { jsonrpc: '2.0', id: 11, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.dualGovernance, 'getConfigProvider()'), 'latest'] },
        { jsonrpc: '2.0', id: 12, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.dualGovernance, 'getVetoSignallingEscrow()'), 'latest'] },
        { jsonrpc: '2.0', id: 13, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.dualGovernance, 'getRageQuitEscrow()'), 'latest'] },
        { jsonrpc: '2.0', id: 14, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.dualGovernance, 'getProposalsCanceller()'), 'latest'] },
        { jsonrpc: '2.0', id: 15, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.dualGovernance, 'getResealManager()'), 'latest'] },
        { jsonrpc: '2.0', id: 16, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.dualGovernance, 'getResealCommittee()'), 'latest'] },
        { jsonrpc: '2.0', id: 17, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.dualGovernance, 'canSubmitProposal()'), 'latest'] },
        { jsonrpc: '2.0', id: 18, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.dualGovernance, 'canCancelAllPendingProposals()'), 'latest'] },
        { jsonrpc: '2.0', id: 19, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.dualGovernance, 'getTiebreakerDetails()'), 'latest'] },
        { jsonrpc: '2.0', id: 20, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.timelock, 'isEmergencyProtectionEnabled()'), 'latest'] },
        { jsonrpc: '2.0', id: 21, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.timelock, 'isEmergencyModeActive()'), 'latest'] },
        { jsonrpc: '2.0', id: 22, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.timelock, 'getEmergencyProtectionDetails()'), 'latest'] },
        { jsonrpc: '2.0', id: 23, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.timelock, 'getAfterSubmitDelay()'), 'latest'] },
        { jsonrpc: '2.0', id: 24, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.timelock, 'getAfterScheduleDelay()'), 'latest'] },
        { jsonrpc: '2.0', id: 25, method: 'eth_call', params: [encodeZeroArgCall(LIDO_DG_CONTRACTS.timelock, 'getProposalsCount()'), 'latest'] },
      ]);

      const chainHex = s1.get(1)?.result;
      const block = s1.get(2)?.result;
      if (typeof chainHex !== 'string' || !block || typeof block !== 'object' || !block.number || !block.timestamp) {
        throw new Error('Incomplete block header');
      }
      const chainId = Number(BigInt(chainHex));
      const blockTag = block.number;
      const blockNumber = Number(BigInt(block.number));
      const blockTimestamp = new Date(Number(BigInt(block.timestamp)) * 1000).toISOString();

      const stateHex = requireHex(s1, 10, 'getStateDetails');
      const effectiveStateCode = Number(decodeUintWord(stateHex, 0));
      const persistedStateCode = Number(decodeUintWord(stateHex, 1));
      const persistedStateEnteredAt = Number(decodeUintWord(stateHex, 2));
      const vetoSignallingActivatedAt = Number(decodeUintWord(stateHex, 3));
      const rageQuitRound = Number(decodeUintWord(stateHex, 6));
      const vetoSignallingDuration = Number(decodeUintWord(stateHex, 7));

      const configProviderAddr = decodeAddressWord(requireHex(s1, 11, 'getConfigProvider'));
      const signallingEscrowAddr = decodeAddressWord(requireHex(s1, 12, 'getVetoSignallingEscrow'));
      const rageQuitEscrowAddr = decodeAddressWord(requireHex(s1, 13, 'getRageQuitEscrow'));
      const proposalsCanceller = decodeAddressWord(requireHex(s1, 14, 'getProposalsCanceller'));
      const resealManager = decodeAddressWord(requireHex(s1, 15, 'getResealManager'));
      const resealCommittee = decodeAddressWord(requireHex(s1, 16, 'getResealCommittee'));
      const canSubmitProposal = decodeBoolWord(requireHex(s1, 17, 'canSubmitProposal'));
      const canCancelAllPendingProposals = decodeBoolWord(requireHex(s1, 18, 'canCancelAllPendingProposals'));

      // TiebreakerDetails is a dynamic struct (pointer at word 0)
      const tbHex = requireHex(s1, 19, 'getTiebreakerDetails');
      const tbBase = Number(decodeUintWord(tbHex, 0)) / 32;
      const tbIsTie = decodeBoolWord(tbHex, tbBase);
      const tbCommittee = decodeAddressWord(tbHex, tbBase + 1);
      const tbTimeout = Number(decodeUintWord(tbHex, tbBase + 2));
      const tbBlockersOffset = Number(decodeUintWord(tbHex, tbBase + 3)) / 32;
      const tbBlockersCount = Number(decodeUintWord(tbHex, tbBase + tbBlockersOffset));
      const tbBlockers: string[] = [];
      for (let i = 0; i < tbBlockersCount; i++) {
        tbBlockers.push(decodeAddressWord(tbHex, tbBase + tbBlockersOffset + 1 + i));
      }

      const emergencyProtectionEnabled = decodeBoolWord(requireHex(s1, 20, 'isEmergencyProtectionEnabled'));
      const emergencyModeActive = decodeBoolWord(requireHex(s1, 21, 'isEmergencyModeActive'));
      const epHex = requireHex(s1, 22, 'getEmergencyProtectionDetails');
      const emergencyModeDuration = decodeUintWord(epHex, 0).toString();
      const emergencyProtectionEndsAfter = decodeUintWord(epHex, 2).toString();
      const afterSubmitDelay = decodeUintWord(requireHex(s1, 23, 'getAfterSubmitDelay')).toString();
      const afterScheduleDelay = decodeUintWord(requireHex(s1, 24, 'getAfterScheduleDelay')).toString();
      const proposalsCount = Number(decodeUintWord(requireHex(s1, 25, 'getProposalsCount')));

      // Stage 2: pinned to blockTag — read ConfigProvider + SignallingEscrow + latest 25 proposals
      const s2Reqs: unknown[] = [
        { jsonrpc: '2.0', id: 50, method: 'eth_call', params: [encodeZeroArgCall(configProviderAddr, 'getDualGovernanceConfig()'), blockTag] },
      ];
      if (!isZeroAddress(signallingEscrowAddr)) {
        s2Reqs.push(
          { jsonrpc: '2.0', id: 51, method: 'eth_call', params: [encodeZeroArgCall(signallingEscrowAddr, 'getRageQuitSupport()'), blockTag] },
          { jsonrpc: '2.0', id: 52, method: 'eth_call', params: [encodeZeroArgCall(signallingEscrowAddr, 'getSignallingEscrowDetails()'), blockTag] },
        );
      }

      const startId = Math.max(1, proposalsCount - 24);
      const proposalIds: number[] = [];
      for (let pid = proposalsCount; pid >= startId; pid--) {
        proposalIds.push(pid);
        s2Reqs.push({
          jsonrpc: '2.0',
          id: 100 + pid,
          method: 'eth_call',
          params: [encodeUintArgCall(LIDO_DG_CONTRACTS.timelock, 'getProposalDetails(uint256)', BigInt(pid)), blockTag],
        });
      }

      const s2 = await rpcBatch(rpcUrl, s2Reqs);
      const cfgHex = requireHex(s2, 50, 'getDualGovernanceConfig');
      // 12 static words inside DualGovernanceConfig.Context
      const params: Record<string, string> = {
        firstSealRageQuitSupport: decodeUintWord(cfgHex, 0).toString(),
        secondSealRageQuitSupport: decodeUintWord(cfgHex, 1).toString(),
        minAssetsLockDuration: decodeUintWord(cfgHex, 2).toString(),
        vetoSignallingMinDuration: decodeUintWord(cfgHex, 3).toString(),
        vetoSignallingMaxDuration: decodeUintWord(cfgHex, 4).toString(),
        vetoSignallingMinActiveDuration: decodeUintWord(cfgHex, 5).toString(),
        vetoSignallingDeactivationMaxDuration: decodeUintWord(cfgHex, 6).toString(),
        vetoCooldownDuration: decodeUintWord(cfgHex, 7).toString(),
        rageQuitExtensionPeriodDuration: decodeUintWord(cfgHex, 8).toString(),
        rageQuitEthWithdrawalsMinDelay: decodeUintWord(cfgHex, 9).toString(),
        rageQuitEthWithdrawalsMaxDelay: decodeUintWord(cfgHex, 10).toString(),
        rageQuitEthWithdrawalsDelayGrowth: decodeUintWord(cfgHex, 11).toString(),
        afterSubmitDelay,
        afterScheduleDelay,
        tiebreakerActivationTimeout: String(tbTimeout),
        emergencyProtectionEnabled: emergencyProtectionEnabled ? 'true' : 'false',
        emergencyModeActive: emergencyModeActive ? 'true' : 'false',
        emergencyModeDuration,
        emergencyProtectionEndsAfter,
      };

      let rageQuitSupportD16 = '0';
      let totalStEthLockedShares = '0';
      let totalStEthClaimedEth = '0';
      let totalUnstEthUnfinalizedShares = '0';
      let totalUnstEthFinalizedEth = '0';
      if (!isZeroAddress(signallingEscrowAddr)) {
        rageQuitSupportD16 = decodeUintWord(requireHex(s2, 51, 'getRageQuitSupport')).toString();
        const escHex = requireHex(s2, 52, 'getSignallingEscrowDetails');
        totalStEthLockedShares = decodeUintWord(escHex, 0).toString();
        totalStEthClaimedEth = decodeUintWord(escHex, 1).toString();
        totalUnstEthUnfinalizedShares = decodeUintWord(escHex, 2).toString();
        totalUnstEthFinalizedEth = decodeUintWord(escHex, 3).toString();
      }

      const proposals: DgProposalRecord[] = [];
      for (const pid of proposalIds) {
        const item = s2.get(100 + pid);
        if (!item || item.error || typeof item.result !== 'string') continue;
        const pHex = item.result;
        const statusCode = Number(decodeUintWord(pHex, 4));
        proposals.push({
          id: Number(decodeUintWord(pHex, 0)),
          executor: decodeAddressWord(pHex, 1),
          submittedAt: Number(decodeUintWord(pHex, 2)),
          scheduledAt: Number(decodeUintWord(pHex, 3)),
          statusCode,
          status: PROPOSAL_STATUS_NAMES[statusCode] ?? `Unknown(${statusCode})`,
        });
      }

      // Keep import used cleanly
      void decodeDynamicAddressArray;

      return {
        generatedAt: new Date().toISOString(),
        chainId,
        rpcUrl,
        blockNumber,
        blockTimestamp,
        contracts: {
          dualGovernance: LIDO_DG_CONTRACTS.dualGovernance,
          configProvider: configProviderAddr,
          timelock: LIDO_DG_CONTRACTS.timelock,
          signallingEscrow: signallingEscrowAddr,
          rageQuitEscrow: rageQuitEscrowAddr,
          proposalsCanceller,
          resealManager,
          resealCommittee,
          tiebreakerCoreCommittee: tbCommittee,
          stEth: LIDO_DG_CONTRACTS.stEth,
          wstEth: LIDO_DG_CONTRACTS.wstEth,
          withdrawalQueue: LIDO_DG_CONTRACTS.withdrawalQueue,
        },
        state: {
          effectiveStateCode,
          effectiveState: DG_STATE_NAMES[effectiveStateCode] ?? `Unknown(${effectiveStateCode})`,
          persistedStateCode,
          persistedState: DG_STATE_NAMES[persistedStateCode] ?? `Unknown(${persistedStateCode})`,
          persistedStateEnteredAt,
          vetoSignallingActivatedAt,
          rageQuitRound,
          vetoSignallingDuration,
          canSubmitProposal,
          canCancelAllPendingProposals,
        },
        escrow: {
          signallingEscrowAddress: signallingEscrowAddr,
          rageQuitEscrowAddress: rageQuitEscrowAddr,
          rageQuitSupportD16,
          totalStEthLockedShares,
          totalStEthClaimedEth,
          totalUnstEthUnfinalizedShares,
          totalUnstEthFinalizedEth,
        },
        tiebreaker: {
          isTie: tbIsTie,
          committee: tbCommittee,
          activationTimeout: tbTimeout,
          sealableWithdrawalBlockers: tbBlockers,
        },
        params,
        proposalsCount,
        proposals,
      };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('All Ethereum RPC endpoints failed');
}
