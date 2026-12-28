export const PUBLIC_MAINNET_RPCS = [
  'https://ethereum-rpc.publicnode.com',
  'https://cloudflare-eth.com',
  'https://1rpc.io/eth',
] as const;

// Verified from lidofinance/dual-governance deploy-artifacts/deploy-artifact-mainnet.toml
export const LIDO_DG_CONTRACTS = {
  dualGovernance: '0xC1db28B3301331277e307FDCfF8DE28242A4486E',
  configProvider: '0xa1692Af6FDfdD1030E4E9c4Bc429986FA64CB5EF',
  timelock: '0xCE0425301C85c5Ea2A0873A2dEe44d78E02D2316',
  adminExecutor: '0x23E0B465633FF5178808F4A75186E2F2F9537021',
  emergencyGovernance: '0x553337946F2FAb8911774b20025fa776B76a7CcE',
  escrowMasterCopy: '0xd6A67636c05BeB5B4a5c90D408b03A63c4e39426',
  resealManager: '0x7914b5a1539b97Bd0bbd155757F25FD79A522d24',
  tiebreakerCoreCommittee: '0xf65614d73952Be91ce0aE7Dd9cFf25Ba15bEE2f5',
  aragonVoting: '0x2e59A20f205bB85a89C53f1936454680651E618e',
  stEth: '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84',
  wstEth: '0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0',
  withdrawalQueue: '0x889edC2eDab5f40e902b864aD4d7AdE8E412F9B1',
} as const;

export const DG_STATE_NAMES = [
  'NotInitialized',
  'Normal',
  'VetoSignalling',
  'VetoSignallingDeactivation',
  'VetoCooldown',
  'RageQuit',
] as const;

export const PROPOSAL_STATUS_NAMES = [
  'NotExist',
  'Submitted',
  'Scheduled',
  'Executed',
  'Cancelled',
] as const;

export type LipStakeholderTag =
  | 'stETH'
  | 'DualGov'
  | 'CSM'
  | 'LDO'
  | 'NodeOps'
  | 'EasyTrack'
  | 'Oracle'
  | 'Security'
  | 'Withdrawals';

export interface DgParamMeta {
  key: string;
  labelEn: string;
  labelVi: string;
  group: 'Thresholds' | 'Veto Timing' | 'RageQuit Delays' | 'Timelock' | 'Emergency';
  unit: 'percentD16' | 'duration' | 'timestamp' | 'bool';
  descEn: string;
  descVi: string;
}

export const DG_PARAM_METADATA: DgParamMeta[] = [
  {
    key: 'firstSealRageQuitSupport',
    labelEn: 'First Seal (VetoSignalling trigger)',
    labelVi: 'Ngưỡng 1 (Kích hoạt VetoSignalling)',
    group: 'Thresholds',
    unit: 'percentD16',
    descEn: '% of stETH supply in Signalling Escrow required to slow/block execution.',
    descVi: '% cung stETH khóa trong Escrow để kích hoạt chặn thực thi đề xuất.',
  },
  {
    key: 'secondSealRageQuitSupport',
    labelEn: 'Second Seal (RageQuit trigger)',
    labelVi: 'Ngưỡng 2 (Kích hoạt RageQuit)',
    group: 'Thresholds',
    unit: 'percentD16',
    descEn: '% of stETH supply in Signalling Escrow required to halt governance and trigger RageQuit.',
    descVi: '% cung stETH khóa trong Escrow để dừng quản trị và mở RageQuit rút ETH.',
  },
  {
    key: 'minAssetsLockDuration',
    labelEn: 'Min assets lock duration',
    labelVi: 'Thời gian khóa stETH tối thiểu',
    group: 'Veto Timing',
    unit: 'duration',
    descEn: 'Minimum time assets must remain locked in Signalling Escrow before unlocking.',
    descVi: 'Thời gian tối thiểu phải khóa tài sản trong Escrow trước khi rút ra.',
  },
  {
    key: 'vetoSignallingMinDuration',
    labelEn: 'VetoSignalling min duration',
    labelVi: 'Thời lượng VetoSignalling tối thiểu',
    group: 'Veto Timing',
    unit: 'duration',
    descEn: 'Minimum duration of VetoSignalling when support crosses the first seal.',
    descVi: 'Thời lượng tối thiểu ở trạng thái VetoSignalling khi chạm Ngưỡng 1.',
  },
  {
    key: 'vetoSignallingMaxDuration',
    labelEn: 'VetoSignalling max duration',
    labelVi: 'Thời lượng VetoSignalling tối đa',
    group: 'Veto Timing',
    unit: 'duration',
    descEn: 'Maximum duration of VetoSignalling as support approaches the second seal.',
    descVi: 'Thời lượng tối đa ở VetoSignalling khi tiến sát Ngưỡng 2.',
  },
  {
    key: 'vetoSignallingMinActiveDuration',
    labelEn: 'VetoSignalling min active duration',
    labelVi: 'Thời gian giữ VetoSignalling tối thiểu',
    group: 'Veto Timing',
    unit: 'duration',
    descEn: 'State cannot exit VetoSignalling earlier than this window.',
    descVi: 'Không thể thoát khỏi VetoSignalling sớm hơn mốc này.',
  },
  {
    key: 'vetoSignallingDeactivationMaxDuration',
    labelEn: 'Deactivation max duration',
    labelVi: 'Thời gian hủy kích hoạt tối đa',
    group: 'Veto Timing',
    unit: 'duration',
    descEn: 'Window for stakers to react before transitioning from Deactivation to VetoCooldown.',
    descVi: 'Khoảng thời gian để người stake phản ứng trước khi chuyển sang VetoCooldown.',
  },
  {
    key: 'vetoCooldownDuration',
    labelEn: 'VetoCooldown duration',
    labelVi: 'Thời lượng VetoCooldown',
    group: 'Veto Timing',
    unit: 'duration',
    descEn: 'Period where non-cancelled proposals can execute while new submissions are paused.',
    descVi: 'Khoảng thời gian đề xuất chưa hủy được thực thi và tạm dừng nộp đề xuất mới.',
  },
  {
    key: 'rageQuitExtensionPeriodDuration',
    labelEn: 'RageQuit extension period',
    labelVi: 'Thời gian gia hạn RageQuit',
    group: 'RageQuit Delays',
    unit: 'duration',
    descEn: 'Extra window after RageQuit withdrawal finalization before normal state resumes.',
    descVi: 'Thời gian gia hạn sau khi hoàn tất rút RageQuit trước khi về trạng thái Normal.',
  },
  {
    key: 'rageQuitEthWithdrawalsMinDelay',
    labelEn: 'RageQuit ETH withdrawal min delay',
    labelVi: 'Độ trễ rút ETH RageQuit tối thiểu',
    group: 'RageQuit Delays',
    unit: 'duration',
    descEn: 'Minimum delay before ETH exits can be claimed after RageQuit completes.',
    descVi: 'Độ trễ tối thiểu trước khi nhận ETH sau khi hoàn tất RageQuit.',
  },
  {
    key: 'rageQuitEthWithdrawalsMaxDelay',
    labelEn: 'RageQuit ETH withdrawal max delay',
    labelVi: 'Độ trễ rút ETH RageQuit tối đa',
    group: 'RageQuit Delays',
    unit: 'duration',
    descEn: 'Cap on ETH withdrawal delay across continuous RageQuits.',
    descVi: 'Trần độ trễ rút ETH khi xảy ra RageQuit liên tiếp.',
  },
  {
    key: 'rageQuitEthWithdrawalsDelayGrowth',
    labelEn: 'Withdrawal delay growth / round',
    labelVi: 'Mức tăng độ trễ / vòng RageQuit',
    group: 'RageQuit Delays',
    unit: 'duration',
    descEn: 'Additional withdrawal delay added for each continuous RageQuit round.',
    descVi: 'Độ trễ cộng thêm cho mỗi vòng RageQuit liên tiếp.',
  },
  {
    key: 'afterSubmitDelay',
    labelEn: 'Timelock afterSubmitDelay',
    labelVi: 'Độ trễ sau khi nộp (Timelock)',
    group: 'Timelock',
    unit: 'duration',
    descEn: 'Minimum wait between proposal submission and scheduling for execution.',
    descVi: 'Thời gian chờ tối thiểu từ lúc nộp đến lúc lên lịch thực thi.',
  },
  {
    key: 'afterScheduleDelay',
    labelEn: 'Timelock afterScheduleDelay',
    labelVi: 'Độ trễ sau khi lên lịch (Timelock)',
    group: 'Timelock',
    unit: 'duration',
    descEn: 'Minimum wait between scheduling and execution on mainnet.',
    descVi: 'Thời gian chờ tối thiểu từ lúc lên lịch đến lúc thực thi.',
  },
  {
    key: 'tiebreakerActivationTimeout',
    labelEn: 'Tiebreaker activation timeout',
    labelVi: 'Thời gian kích hoạt Tiebreaker',
    group: 'Timelock',
    unit: 'duration',
    descEn: 'Timeout in RageQuit before the Tiebreaker committee may unblock stuck withdrawals.',
    descVi: 'Thời hạn chờ trong RageQuit trước khi Ủy ban Tiebreaker can thiệp gỡ kẹt.',
  },
  {
    key: 'emergencyProtectionEnabled',
    labelEn: 'Emergency protection enabled',
    labelVi: 'Bảo vệ khẩn cấp đang bật',
    group: 'Emergency',
    unit: 'bool',
    descEn: 'Live on-chain flag from EmergencyProtectedTimelock.isEmergencyProtectionEnabled().',
    descVi: 'Cờ on-chain trực tiếp từ isEmergencyProtectionEnabled().',
  },
  {
    key: 'emergencyModeActive',
    labelEn: 'Emergency mode active',
    labelVi: 'Chế độ khẩn cấp đang chạy',
    group: 'Emergency',
    unit: 'bool',
    descEn: 'Live on-chain flag from EmergencyProtectedTimelock.isEmergencyModeActive().',
    descVi: 'Cờ on-chain trực tiếp từ isEmergencyModeActive().',
  },
  {
    key: 'emergencyModeDuration',
    labelEn: 'Emergency mode duration',
    labelVi: 'Thời lượng chế độ khẩn cấp',
    group: 'Emergency',
    unit: 'duration',
    descEn: 'Maximum duration of active Emergency Mode once triggered.',
    descVi: 'Thời lượng tối đa khi Chế độ khẩn cấp được kích hoạt.',
  },
  {
    key: 'emergencyProtectionEndsAfter',
    labelEn: 'Emergency protection end date',
    labelVi: 'Ngày hết hạn bảo vệ khẩn cấp',
    group: 'Emergency',
    unit: 'timestamp',
    descEn: 'UTC timestamp when Emergency Protection automatically expires unless renewed.',
    descVi: 'Thời điểm UTC khi quyền bảo vệ khẩn cấp tự động hết hạn.',
  },
];
