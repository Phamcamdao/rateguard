export type PlatformPreset = 'direct' | 'upwork' | 'fiverr' | 'custom';

export interface ReverseRateInputs {
  desiredNetAnnual: number;
  taxRatePct: number;
  billableHoursPerWeek: number;
  weeksOffPerYear: number;
  monthlyExpenses: number;
  platform: PlatformPreset;
  customPlatformFeePct: number;
  safetyBufferPct: number;
}

export interface ReverseRateResult {
  billableWeeks: number;
  billableHoursPerYear: number;
  annualExpenses: number;
  platformFeePct: number;
  preTaxBeforeExpenses: number;
  preTaxNeeded: number;
  bufferAmount: number;
  grossBeforePlatformFee: number;
  grossRevenueNeeded: number;
  annualTaxVault: number;
  annualPlatformFees: number;
  minHourlyRate: number;
  recommendedDayRate: number;
  monthlyRevenueNeeded: number;
  naiveHourlyRate: number;
  underchargeGapPct: number;
  breakdown: {
    takeHomePct: number;
    taxPct: number;
    platformFeePct: number;
    expensesPct: number;
    bufferPct: number;
  };
}

export interface ScopeCreepInputs {
  quotedPrice: number;
  estimatedHours: number;
  extraRevisions: number;
  hoursPerRevision: number;
  unplannedAdminHours: number;
  targetHourlyRate: number;
}

export interface ScopeCreepResult {
  plannedHourlyRate: number;
  extraRevisionHours: number;
  totalExtraHours: number;
  actualTotalHours: number;
  actualHourlyRate: number;
  hourlyDropAmount: number;
  hourlyDropPct: number;
  unpaidValueLost: number;
  recommendedChangeOrderFee: number;
  severity: 'healthy' | 'warning' | 'danger';
}

export const PLATFORM_FEE_MAP: Record<Exclude<PlatformPreset, 'custom'>, number> = {
  direct: 0,
  upwork: 10,
  fiverr: 20,
};

export const DEFAULT_RATE_INPUTS: ReverseRateInputs = {
  desiredNetAnnual: 60000,
  taxRatePct: 30,
  billableHoursPerWeek: 22,
  weeksOffPerYear: 4,
  monthlyExpenses: 350,
  platform: 'direct',
  customPlatformFeePct: 10,
  safetyBufferPct: 15,
};

export const DEFAULT_SCOPE_INPUTS: ScopeCreepInputs = {
  quotedPrice: 2500,
  estimatedHours: 30,
  extraRevisions: 5,
  hoursPerRevision: 3,
  unplannedAdminHours: 4,
  targetHourlyRate: 85,
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}

export function getPlatformFeePct(platform: PlatformPreset, customFeePct: number): number {
  if (platform === 'custom') {
    return clamp(customFeePct, 0, 50);
  }
  return PLATFORM_FEE_MAP[platform];
}

export function calculateReverseRate(inputs: ReverseRateInputs): ReverseRateResult {
  const desiredNet = clamp(inputs.desiredNetAnnual, 0, 10_000_000);
  const taxRate = clamp(inputs.taxRatePct, 0, 75) / 100;
  const billableHoursPerWeek = clamp(inputs.billableHoursPerWeek, 1, 80);
  const weeksOff = clamp(inputs.weeksOffPerYear, 0, 50);
  const monthlyExpenses = clamp(inputs.monthlyExpenses, 0, 100_000);
  const platformFeePct = getPlatformFeePct(inputs.platform, inputs.customPlatformFeePct);
  const platformFeeRate = platformFeePct / 100;
  const bufferRate = clamp(inputs.safetyBufferPct, 0, 100) / 100;

  const billableWeeks = Math.max(1, 52 - weeksOff);
  const billableHoursPerYear = billableWeeks * billableHoursPerWeek;
  const annualExpenses = monthlyExpenses * 12;

  // Compound reverse gross-up:
  // 1) Gross up desired net for self-employment & income taxes
  const preTaxBeforeExpenses = desiredNet / (1 - taxRate);
  const annualTaxVault = preTaxBeforeExpenses - desiredNet;

  // 2) Add deductible annual business expenses
  const preTaxNeeded = preTaxBeforeExpenses + annualExpenses;

  // 3) Add safety buffer for slow months / late invoices
  const bufferAmount = preTaxNeeded * bufferRate;
  const grossBeforePlatformFee = preTaxNeeded + bufferAmount;

  // 4) Gross up for platform fees (taken off the top BEFORE taxes & expenses)
  const grossRevenueNeeded = grossBeforePlatformFee / (1 - platformFeeRate);
  const annualPlatformFees = grossRevenueNeeded - grossBeforePlatformFee;

  const minHourlyRate = grossRevenueNeeded / billableHoursPerYear;
  const recommendedDayRate = minHourlyRate * 8;
  const monthlyRevenueNeeded = grossRevenueNeeded / 12;

  // Naive salary/2080 mistake comparison
  const naiveHourlyRate = desiredNet / 2080;
  const underchargeGapPct =
    minHourlyRate > 0 ? Math.max(0, ((minHourlyRate - naiveHourlyRate) / minHourlyRate) * 100) : 0;

  const safeGross = Math.max(grossRevenueNeeded, 1);

  return {
    billableWeeks,
    billableHoursPerYear,
    annualExpenses,
    platformFeePct,
    preTaxBeforeExpenses,
    preTaxNeeded,
    bufferAmount,
    grossBeforePlatformFee,
    grossRevenueNeeded,
    annualTaxVault,
    annualPlatformFees,
    minHourlyRate,
    recommendedDayRate,
    monthlyRevenueNeeded,
    naiveHourlyRate,
    underchargeGapPct,
    breakdown: {
      takeHomePct: (desiredNet / safeGross) * 100,
      taxPct: (annualTaxVault / safeGross) * 100,
      platformFeePct: (annualPlatformFees / safeGross) * 100,
      expensesPct: (annualExpenses / safeGross) * 100,
      bufferPct: (bufferAmount / safeGross) * 100,
    },
  };
}

export function calculateScopeCreep(inputs: ScopeCreepInputs): ScopeCreepResult {
  const quotedPrice = clamp(inputs.quotedPrice, 0, 10_000_000);
  const estimatedHours = clamp(inputs.estimatedHours, 1, 10_000);
  const extraRevisions = clamp(inputs.extraRevisions, 0, 50);
  const hoursPerRevision = clamp(inputs.hoursPerRevision, 0, 100);
  const unplannedAdminHours = clamp(inputs.unplannedAdminHours, 0, 500);

  const plannedHourlyRate = quotedPrice / estimatedHours;
  const extraRevisionHours = extraRevisions * hoursPerRevision;
  const totalExtraHours = extraRevisionHours + unplannedAdminHours;
  const actualTotalHours = estimatedHours + totalExtraHours;
  const actualHourlyRate = quotedPrice / actualTotalHours;

  const hourlyDropAmount = Math.max(0, plannedHourlyRate - actualHourlyRate);
  const hourlyDropPct =
    plannedHourlyRate > 0 ? (hourlyDropAmount / plannedHourlyRate) * 100 : 0;

  const effectiveRateBasis =
    inputs.targetHourlyRate > 0 ? inputs.targetHourlyRate : plannedHourlyRate;
  const unpaidValueLost = totalExtraHours * plannedHourlyRate;
  const recommendedChangeOrderFee = totalExtraHours * effectiveRateBasis;

  let severity: 'healthy' | 'warning' | 'danger' = 'healthy';
  if (hourlyDropPct >= 30) {
    severity = 'danger';
  } else if (hourlyDropPct >= 12) {
    severity = 'warning';
  }

  return {
    plannedHourlyRate,
    extraRevisionHours,
    totalExtraHours,
    actualTotalHours,
    actualHourlyRate,
    hourlyDropAmount,
    hourlyDropPct,
    unpaidValueLost,
    recommendedChangeOrderFee,
    severity,
  };
}

export function formatCurrency(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '$0';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatPercent(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '0%';
  return `${value.toFixed(decimals)}%`;
}
