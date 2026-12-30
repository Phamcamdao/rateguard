import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Check,
  Copy,
  FileDown,
  RotateCcw,
  ShieldCheck,
  TrendingDown,
} from 'lucide-react';
import {
  calculateReverseRate,
  calculateScopeCreep,
  DEFAULT_RATE_INPUTS,
  DEFAULT_SCOPE_INPUTS,
  formatCurrency,
  formatPercent,
  type PlatformPreset,
  type ReverseRateInputs,
  type ScopeCreepInputs,
} from '../lib/calculations';
import { generateQuotePdf, hasNonWinAnsiChars, type QuotePdfData } from '../lib/pdfGenerator';

export type ActiveTab = 'rate' | 'scope' | 'quote';

interface RateGuardAppProps {
  initialTab?: ActiveTab;
  presetPlatform?: PlatformPreset;
}

const STORAGE_KEY = 'rateguard_state_v1';

const TAX_PRESETS = [
  { label: 'US Self-Employed (30%)', value: 30 },
  { label: 'UK Sole Trader (25%)', value: 25 },
  { label: 'EU / High Tax (35%)', value: 35 },
  { label: 'Low Tax (15%)', value: 15 },
];

const PLATFORM_OPTIONS: { id: PlatformPreset; label: string; feeText: string }[] = [
  { id: 'direct', label: 'Direct Client', feeText: '0% fee' },
  { id: 'upwork', label: 'Upwork', feeText: '10% fee' },
  { id: 'fiverr', label: 'Fiverr', feeText: '20% fee' },
  { id: 'custom', label: 'Custom', feeText: 'Set %' },
];

const PAYMENT_TERM_OPTIONS = [
  '50% non-refundable deposit to begin work; remaining 50% due upon final delivery prior to source file handoff.',
  '100% upfront payment prior to project kickoff.',
  '30% deposit to start, 40% at midpoint milestone approval, 30% upon final delivery.',
  'Net-15 invoice issued upon milestone completion (1.5% monthly late fee after 15 days).',
];

const DEFAULT_QUOTE_DATA: QuotePdfData = {
  freelancerName: '',
  freelancerEmail: '',
  clientName: '',
  projectTitle: 'Website Redesign & Development',
  projectSummary:
    'Complete responsive design, frontend implementation, performance optimization, and launch handoff.',
  quoteAmount: 2500,
  estimatedHours: 30,
  includedRevisions: 2,
  extraRevisionHourlyRate: 85,
  paymentTerms: PAYMENT_TERM_OPTIONS[0],
  validDays: 14,
};

function parseNumInput(raw: string): number {
  if (raw.trim() === '') return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function RateGuardApp({
  initialTab = 'rate',
  presetPlatform,
}: RateGuardAppProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>(initialTab);
  const [rateInputs, setRateInputs] = useState<ReverseRateInputs>({
    ...DEFAULT_RATE_INPUTS,
    ...(presetPlatform ? { platform: presetPlatform } : {}),
  });
  const [scopeInputs, setScopeInputs] = useState<ScopeCreepInputs>(DEFAULT_SCOPE_INPUTS);
  const [quoteData, setQuoteData] = useState<QuotePdfData>(DEFAULT_QUOTE_DATA);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [pdfDownloaded, setPdfDownloaded] = useState(false);
  const hasUserEditedRef = useRef(false);

  // Load persisted state safely on client (without clobbering route-specific presetPlatform)
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.rateInputs) {
          setRateInputs((prev) => ({
            ...prev,
            ...parsed.rateInputs,
            ...(presetPlatform ? { platform: presetPlatform } : {}),
          }));
        }
        if (parsed.scopeInputs) {
          setScopeInputs((prev) => ({ ...prev, ...parsed.scopeInputs }));
        }
        if (parsed.quoteData) {
          setQuoteData((prev) => ({ ...prev, ...parsed.quoteData }));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [presetPlatform]);

  // Only persist after user actually edits something (prevents visiting /upwork from overwriting / platform)
  useEffect(() => {
    if (!hasUserEditedRef.current) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ rateInputs, scopeInputs, quoteData })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [rateInputs, scopeInputs, quoteData]);

  const updateRate = (patch: Partial<ReverseRateInputs>) => {
    hasUserEditedRef.current = true;
    setRateInputs((prev) => ({ ...prev, ...patch }));
  };

  const updateScope = (patch: Partial<ScopeCreepInputs>) => {
    hasUserEditedRef.current = true;
    setScopeInputs((prev) => ({ ...prev, ...patch }));
  };

  const updateQuote = (patch: Partial<QuotePdfData>) => {
    hasUserEditedRef.current = true;
    setQuoteData((prev) => ({ ...prev, ...patch }));
  };

  const rateResult = useMemo(() => calculateReverseRate(rateInputs), [rateInputs]);
  const scopeResult = useMemo(() => calculateScopeCreep(scopeInputs), [scopeInputs]);

  const hasNonLatinPdfWarning = useMemo(() => {
    const combined = [
      quoteData.freelancerName,
      quoteData.freelancerEmail,
      quoteData.clientName,
      quoteData.projectTitle,
      quoteData.projectSummary,
    ].join(' ');
    return hasNonWinAnsiChars(combined);
  }, [quoteData]);

  const handleReset = () => {
    hasUserEditedRef.current = false;
    setRateInputs({
      ...DEFAULT_RATE_INPUTS,
      ...(presetPlatform ? { platform: presetPlatform } : {}),
    });
    setScopeInputs(DEFAULT_SCOPE_INPUTS);
    setQuoteData(DEFAULT_QUOTE_DATA);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleUseRateInQuote = () => {
    hasUserEditedRef.current = true;
    const roundedRate = Math.ceil(rateResult.minHourlyRate);
    const hours = quoteData.estimatedHours > 0 ? quoteData.estimatedHours : 30;
    setQuoteData((prev) => ({
      ...prev,
      extraRevisionHourlyRate: roundedRate,
      quoteAmount: roundedRate * hours,
    }));
    setActiveTab('quote');
  };

  const handleUseRateInScope = () => {
    hasUserEditedRef.current = true;
    const roundedRate = Math.ceil(rateResult.minHourlyRate);
    const hours = scopeInputs.estimatedHours > 0 ? scopeInputs.estimatedHours : 30;
    setScopeInputs((prev) => ({
      ...prev,
      targetHourlyRate: roundedRate,
      quotedPrice: roundedRate * hours,
    }));
    setActiveTab('scope');
  };

  const handleUseScopeInQuote = () => {
    hasUserEditedRef.current = true;
    const rate =
      scopeInputs.targetHourlyRate > 0
        ? scopeInputs.targetHourlyRate
        : Math.ceil(scopeResult.plannedHourlyRate);
    setQuoteData((prev) => ({
      ...prev,
      quoteAmount: scopeInputs.quotedPrice,
      estimatedHours: scopeInputs.estimatedHours,
      extraRevisionHourlyRate: Math.ceil(rate),
    }));
    setActiveTab('quote');
  };

  const handleCopyChangeOrderEmail = async () => {
    if (scopeResult.totalExtraHours <= 0) return;
    const effectiveRate =
      scopeInputs.targetHourlyRate > 0
        ? scopeInputs.targetHourlyRate
        : Math.ceil(scopeResult.plannedHourlyRate);

    const emailText = `Hi [Client Name],

Thanks for the additional feedback! Happy to handle these extra updates for you.

Since we've already completed the revision rounds included in our original agreement, these additional changes will take approximately ${scopeResult.totalExtraHours} extra hours. Based on my standard rate of ${formatCurrency(effectiveRate)}/hr, I've prepared a quick Change Order for ${formatCurrency(scopeResult.recommendedChangeOrderFee)}.

Once you reply to approve this Change Order, I'll get started right away and have everything delivered by [Date].

Best,
[Your Name]`;

    const ok = await copyTextSafe(emailText);
    if (ok) {
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2500);
    }
  };

  const handleDownloadPdf = (e: React.FormEvent) => {
    e.preventDefault();
    generateQuotePdf(quoteData);
    setPdfDownloaded(true);
    setTimeout(() => setPdfDownloaded(false), 2500);
  };

  const severityStyles = {
    healthy: {
      border: 'border-emerald-200',
      bg: 'bg-emerald-50',
      text: 'text-emerald-700',
      badge: 'bg-emerald-100 text-emerald-800',
      label: 'Scope Under Control',
    },
    warning: {
      border: 'border-amber-200',
      bg: 'bg-amber-50',
      text: 'text-amber-700',
      badge: 'bg-amber-100 text-amber-800',
      label: 'Margin Eroding',
    },
    danger: {
      border: 'border-rose-200',
      bg: 'bg-rose-50',
      text: 'text-rose-700',
      badge: 'bg-rose-100 text-rose-800',
      label: 'Severe Scope Creep Alert',
    },
  }[scopeResult.severity];

  return (
    <div className="w-full">
      {/* Top Tab Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="RateGuard tools"
          className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'rate'}
            onClick={() => setActiveTab('rate')}
            className={`flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'rate'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Calculator className="h-4 w-4" />
            <span>1. Reverse Rate</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'scope'}
            onClick={() => setActiveTab('scope')}
            className={`flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'scope'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <TrendingDown className="h-4 w-4" />
            <span>2. Scope Creep Simulator</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'quote'}
            onClick={() => setActiveTab('quote')}
            className={`flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'quote'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <FileDown className="h-4 w-4" />
            <span>3. Quote PDF</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-sm transition hover:border-slate-300 hover:text-slate-900"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset defaults
        </button>
      </div>

      {/* TAB 1: REVERSE RATE CALCULATOR */}
      {activeTab === 'rate' && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Inputs Panel */}
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Your Real Numbers</h2>
              <p className="mt-1 text-sm text-slate-600">
                Work backwards from what you actually want to keep after taxes, platform fees, and
                unbilled admin time.
              </p>
            </div>

            {/* Desired Net Annual */}
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="desiredNetAnnual"
                  className="text-sm font-semibold text-slate-800"
                >
                  Desired Annual Take-Home (Net Profit)
                </label>
                <span className="text-sm font-bold text-emerald-700">
                  {formatCurrency(rateInputs.desiredNetAnnual)}/yr
                </span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-medium text-slate-500">
                    $
                  </span>
                  <input
                    id="desiredNetAnnual"
                    type="number"
                    min={0}
                    step="any"
                    placeholder="0"
                    value={rateInputs.desiredNetAnnual === 0 ? '' : rateInputs.desiredNetAnnual}
                    onChange={(e) =>
                      updateRate({ desiredNetAnnual: parseNumInput(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-8 pr-4 font-semibold text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <span className="text-xs font-medium text-slate-500">
                  ({formatCurrency(rateInputs.desiredNetAnnual / 12)}/mo net)
                </span>
              </div>
            </div>

            {/* Platform Selector */}
            <div>
              <label className="text-sm font-semibold text-slate-800">
                Where do you get clients? (Platform Fee)
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PLATFORM_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateRate({ platform: opt.id })}
                    className={`cursor-pointer rounded-xl border px-3 py-2.5 text-left transition ${
                      rateInputs.platform === opt.id
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-500'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className="mt-0.5 text-xs text-slate-500">{opt.feeText}</div>
                  </button>
                ))}
              </div>
              {rateInputs.platform === 'custom' && (
                <div className="mt-3 flex items-center gap-3">
                  <label htmlFor="customPlatformFee" className="text-xs font-medium text-slate-600">
                    Custom platform fee (%):
                  </label>
                  <input
                    id="customPlatformFee"
                    type="number"
                    min={0}
                    max={50}
                    step="any"
                    placeholder="0"
                    value={
                      rateInputs.customPlatformFeePct === 0 ? '' : rateInputs.customPlatformFeePct
                    }
                    onChange={(e) =>
                      updateRate({ customPlatformFeePct: parseNumInput(e.target.value) })
                    }
                    className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Tax Rate */}
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="taxRatePct" className="text-sm font-semibold text-slate-800">
                  Effective Tax Rate (Income + Self-Employment)
                </label>
                <span className="text-sm font-bold text-amber-700">{rateInputs.taxRatePct}%</span>
              </div>
              <input
                id="taxRatePct"
                type="range"
                min={0}
                max={60}
                step={1}
                value={rateInputs.taxRatePct}
                onChange={(e) => updateRate({ taxRatePct: Number(e.target.value) })}
                className="mt-2 w-full"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {TAX_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => updateRate({ taxRatePct: preset.value })}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      rateInputs.taxRatePct === preset.value
                        ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-400'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Billable Hours & Weeks Off */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="billableHours" className="text-sm font-semibold text-slate-800">
                    Billable Hours / Week
                  </label>
                  <span className="text-sm font-bold text-slate-900">
                    {rateInputs.billableHoursPerWeek}h
                  </span>
                </div>
                <input
                  id="billableHours"
                  type="range"
                  min={5}
                  max={50}
                  step={1}
                  value={rateInputs.billableHoursPerWeek}
                  onChange={(e) => updateRate({ billableHoursPerWeek: Number(e.target.value) })}
                  className="mt-2 w-full"
                />
                {rateInputs.billableHoursPerWeek > 30 ? (
                  <p className="mt-1.5 text-xs font-medium text-amber-700">
                    Warning: Most solo freelancers only bill 15–25h/week after sales, emails &amp;
                    invoicing.
                  </p>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500">
                    Realistic range: 15–25 billable hrs/wk.
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="weeksOff" className="text-sm font-semibold text-slate-800">
                    Unpaid Weeks Off / Year
                  </label>
                  <span className="text-sm font-bold text-slate-900">
                    {rateInputs.weeksOffPerYear} wks
                  </span>
                </div>
                <input
                  id="weeksOff"
                  type="range"
                  min={0}
                  max={16}
                  step={1}
                  value={rateInputs.weeksOffPerYear}
                  onChange={(e) => updateRate({ weeksOffPerYear: Number(e.target.value) })}
                  className="mt-2 w-full"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  Vacation, sick days &amp; holidays ({rateResult.billableWeeks} working wks/yr).
                </p>
              </div>
            </div>

            {/* Monthly Expenses & Safety Buffer */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="monthlyExpenses" className="text-sm font-semibold text-slate-800">
                  Monthly Business Expenses
                </label>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-medium text-slate-500">
                    $
                  </span>
                  <input
                    id="monthlyExpenses"
                    type="number"
                    min={0}
                    step="any"
                    placeholder="0"
                    value={rateInputs.monthlyExpenses === 0 ? '' : rateInputs.monthlyExpenses}
                    onChange={(e) => updateRate({ monthlyExpenses: parseNumInput(e.target.value) })}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-8 pr-3 font-semibold text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Software, AI tools, hardware, insurance.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="safetyBuffer" className="text-sm font-semibold text-slate-800">
                    Slow-Month Buffer
                  </label>
                  <span className="text-sm font-bold text-sky-700">
                    {rateInputs.safetyBufferPct}%
                  </span>
                </div>
                <input
                  id="safetyBuffer"
                  type="range"
                  min={0}
                  max={35}
                  step={5}
                  value={rateInputs.safetyBufferPct}
                  onChange={(e) => updateRate({ safetyBufferPct: Number(e.target.value) })}
                  className="mt-3 w-full"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Protects against dry spells &amp; late payments.
                </p>
              </div>
            </div>
          </div>

          {/* Results Panel */}
          <div className="flex flex-col justify-between space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
            <div className="space-y-5">
              {/* Primary Hero Rate */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  Minimum Hourly Rate You Must Charge
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
                    {formatCurrency(Math.ceil(rateResult.minHourlyRate))}
                  </span>
                  <span className="text-lg font-semibold text-emerald-700">/ hour</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 border-t border-emerald-200 pt-3 text-sm">
                  <div>
                    <div className="text-xs text-slate-600">Day Rate (8h)</div>
                    <div className="font-bold text-slate-900">
                      {formatCurrency(Math.ceil(rateResult.recommendedDayRate))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-600">Monthly Gross Target</div>
                    <div className="font-bold text-slate-900">
                      {formatCurrency(Math.ceil(rateResult.monthlyRevenueNeeded))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Naive Salary Trap Comparison */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-bold text-slate-900">
                      Why &ldquo;Salary ÷ 2,080&rdquo; traps freelancers
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">
                      Dividing {formatCurrency(rateInputs.desiredNetAnnual)} by 2,080 hours gives{' '}
                      <span className="font-bold text-rose-700">
                        {formatCurrency(rateResult.naiveHourlyRate, 0)}/hr
                      </span>
                      —that&apos;s{' '}
                      <span className="font-bold text-slate-900">
                        {formatPercent(rateResult.underchargeGapPct, 0)} below
                      </span>{' '}
                      what you actually need across {rateResult.billableHoursPerYear.toLocaleString()}{' '}
                      billable hours/yr.
                    </p>
                  </div>
                </div>
              </div>

              {/* Stacked Breakdown Bar */}
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Where Your Gross Revenue Goes</span>
                  <span className="font-bold text-slate-900">
                    {formatCurrency(Math.ceil(rateResult.grossRevenueNeeded))}/yr
                  </span>
                </div>
                <div className="mt-2 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    style={{ width: `${rateResult.breakdown.takeHomePct}%` }}
                    className="bg-emerald-500 transition-all duration-200"
                    title="Take-Home Profit"
                  />
                  <div
                    style={{ width: `${rateResult.breakdown.taxPct}%` }}
                    className="bg-amber-500 transition-all duration-200"
                    title="Tax Vault"
                  />
                  {rateResult.breakdown.platformFeePct > 0 && (
                    <div
                      style={{ width: `${rateResult.breakdown.platformFeePct}%` }}
                      className="bg-rose-500 transition-all duration-200"
                      title="Platform Fees"
                    />
                  )}
                  <div
                    style={{ width: `${rateResult.breakdown.expensesPct}%` }}
                    className="bg-indigo-500 transition-all duration-200"
                    title="Business Expenses"
                  />
                  <div
                    style={{ width: `${rateResult.breakdown.bufferPct}%` }}
                    className="bg-sky-500 transition-all duration-200"
                    title="Safety Buffer"
                  />
                </div>

                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-2 text-slate-700">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                      Your Net Take-Home
                    </dt>
                    <dd className="font-bold text-slate-900">
                      {formatCurrency(rateInputs.desiredNetAnnual)}{' '}
                      <span className="font-normal text-slate-500">
                        ({formatPercent(rateResult.breakdown.takeHomePct)})
                      </span>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-2 text-slate-700">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                      Tax Vault (Set Aside!)
                    </dt>
                    <dd className="font-bold text-amber-700">
                      {formatCurrency(Math.ceil(rateResult.annualTaxVault))}{' '}
                      <span className="font-normal text-slate-500">
                        ({formatPercent(rateResult.breakdown.taxPct)})
                      </span>
                    </dd>
                  </div>
                  {rateResult.annualPlatformFees > 0 && (
                    <div className="flex items-center justify-between">
                      <dt className="flex items-center gap-2 text-slate-700">
                        <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                        Platform Fees ({rateResult.platformFeePct}%)
                      </dt>
                      <dd className="font-bold text-rose-700">
                        {formatCurrency(Math.ceil(rateResult.annualPlatformFees))}{' '}
                        <span className="font-normal text-slate-500">
                          ({formatPercent(rateResult.breakdown.platformFeePct)})
                        </span>
                      </dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-2 text-slate-700">
                      <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
                      Annual Expenses
                    </dt>
                    <dd className="font-semibold text-slate-800">
                      {formatCurrency(rateResult.annualExpenses)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-2 text-slate-700">
                      <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                      Safety Buffer ({rateInputs.safetyBufferPct}%)
                    </dt>
                    <dd className="font-semibold text-sky-700">
                      {formatCurrency(Math.ceil(rateResult.bufferAmount))}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Action CTAs */}
            <div className="space-y-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={handleUseRateInQuote}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
              >
                <span>Generate Protected Quote PDF with This Rate</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleUseRateInScope}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <span>Test This Rate in Scope Creep Simulator</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SCOPE CREEP SIMULATOR */}
      {activeTab === 'scope' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Fixed-Price Reality Check</h2>
              <p className="mt-1 text-sm text-slate-600">
                Slide the extra revision rounds below to see how fast &ldquo;just one quick
                tweak&rdquo; destroys your effective hourly rate.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="quotedPrice" className="text-xs font-semibold text-slate-800">
                  Fixed Quote ($)
                </label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-500">
                    $
                  </span>
                  <input
                    id="quotedPrice"
                    type="number"
                    min={0}
                    step="any"
                    placeholder="0"
                    value={scopeInputs.quotedPrice === 0 ? '' : scopeInputs.quotedPrice}
                    onChange={(e) => {
                      const nextPrice = parseNumInput(e.target.value);
                      const nextPlanned =
                        scopeInputs.estimatedHours > 0
                          ? Math.ceil(nextPrice / scopeInputs.estimatedHours)
                          : scopeInputs.targetHourlyRate;
                      updateScope({ quotedPrice: nextPrice, targetHourlyRate: nextPlanned });
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-7 pr-2.5 text-sm font-semibold text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="estimatedHours" className="text-xs font-semibold text-slate-800">
                  Est. Hours
                </label>
                <input
                  id="estimatedHours"
                  type="number"
                  min={1}
                  step={1}
                  placeholder="1"
                  value={scopeInputs.estimatedHours === 0 ? '' : scopeInputs.estimatedHours}
                  onChange={(e) => {
                    const nextHours = parseNumInput(e.target.value);
                    const nextPlanned =
                      nextHours > 0
                        ? Math.ceil(scopeInputs.quotedPrice / nextHours)
                        : scopeInputs.targetHourlyRate;
                    updateScope({ estimatedHours: nextHours, targetHourlyRate: nextPlanned });
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="changeOrderRate" className="text-xs font-semibold text-slate-800">
                  Change-Order $/hr
                </label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-500">
                    $
                  </span>
                  <input
                    id="changeOrderRate"
                    type="number"
                    min={0}
                    step="any"
                    placeholder="0"
                    value={scopeInputs.targetHourlyRate === 0 ? '' : scopeInputs.targetHourlyRate}
                    onChange={(e) =>
                      updateScope({ targetHourlyRate: parseNumInput(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-7 pr-2.5 text-sm font-semibold text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Extra Revisions Slider */}
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
              <div className="flex items-center justify-between">
                <label htmlFor="extraRevisions" className="text-sm font-bold text-rose-900">
                  Unpaid Extra Revision Rounds
                </label>
                <span className="rounded-md bg-rose-600 px-2.5 py-0.5 text-sm font-bold text-white">
                  +{scopeInputs.extraRevisions} rounds
                </span>
              </div>
              <input
                id="extraRevisions"
                type="range"
                min={0}
                max={15}
                step={1}
                value={scopeInputs.extraRevisions}
                onChange={(e) => updateScope({ extraRevisions: Number(e.target.value) })}
                className="mt-3 w-full accent-rose-600"
              />
              <div className="mt-1 flex justify-between text-[11px] font-medium text-rose-700/80">
                <span>0 (Clean)</span>
                <span>5 (&ldquo;Quick tweaks&rdquo;)</span>
                <span>15 (Nightmare client)</span>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="hoursPerRevision" className="text-sm font-semibold text-slate-800">
                    Hours / Revision Round
                  </label>
                  <span className="text-sm font-bold text-slate-900">
                    {scopeInputs.hoursPerRevision}h
                  </span>
                </div>
                <input
                  id="hoursPerRevision"
                  type="range"
                  min={0.5}
                  max={10}
                  step={0.5}
                  value={scopeInputs.hoursPerRevision}
                  onChange={(e) => updateScope({ hoursPerRevision: Number(e.target.value) })}
                  className="mt-2 w-full"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="unplannedAdmin" className="text-sm font-semibold text-slate-800">
                    Unplanned Calls / Slack
                  </label>
                  <span className="text-sm font-bold text-slate-900">
                    {scopeInputs.unplannedAdminHours}h
                  </span>
                </div>
                <input
                  id="unplannedAdmin"
                  type="range"
                  min={0}
                  max={25}
                  step={1}
                  value={scopeInputs.unplannedAdminHours}
                  onChange={(e) => updateScope({ unplannedAdminHours: Number(e.target.value) })}
                  className="mt-2 w-full"
                />
              </div>
            </div>
          </div>

          {/* Scope Creep Results */}
          <div className="flex flex-col justify-between space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-6">
            <div className="space-y-5">
              <div className={`rounded-xl border p-5 ${severityStyles.border} ${severityStyles.bg}`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-bold uppercase tracking-wider ${severityStyles.text}`}>
                    {severityStyles.label}
                  </span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${severityStyles.badge}`}>
                    -{formatPercent(scopeResult.hourlyDropPct, 0)} Hourly Pay
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-slate-600">Planned Hourly Rate</div>
                    <div className="mt-1 text-2xl font-bold text-slate-800">
                      {formatCurrency(scopeResult.plannedHourlyRate, 0)}/hr
                    </div>
                    <div className="text-xs text-slate-500">
                      {Math.max(1, scopeInputs.estimatedHours)} hrs planned
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-600">ACTUAL Hourly Rate</div>
                    <div className={`mt-1 text-3xl font-extrabold ${severityStyles.text}`}>
                      {formatCurrency(scopeResult.actualHourlyRate, 0)}/hr
                    </div>
                    <div className="text-xs font-medium text-slate-700">
                      {scopeResult.actualTotalHours} total hrs worked
                    </div>
                  </div>
                </div>

                {/* Visual Drop Comparison */}
                <div className="mt-4 space-y-2 border-t border-slate-200/80 pt-4 text-xs">
                  <div>
                    <div className="mb-1 flex justify-between text-slate-600">
                      <span>Planned rate</span>
                      <span>{formatCurrency(scopeResult.plannedHourlyRate, 0)}/hr</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-white">
                      <div className="h-2.5 w-full rounded-full bg-emerald-500" />
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-slate-800">
                      <span>Actual effective rate</span>
                      <span className="font-bold">
                        {formatCurrency(scopeResult.actualHourlyRate, 0)}/hr
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-white">
                      <div
                        style={{
                          width: `${Math.max(5, 100 - scopeResult.hourlyDropPct)}%`,
                        }}
                        className={`h-2.5 rounded-full transition-all duration-200 ${
                          scopeResult.severity === 'danger'
                            ? 'bg-rose-600'
                            : scopeResult.severity === 'warning'
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Financial Impact Cards */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs font-medium text-slate-600">Free Labor Given Away</div>
                  <div className="mt-1 text-2xl font-extrabold text-rose-600">
                    {formatCurrency(scopeResult.unpaidValueLost, 0)}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {scopeResult.totalExtraHours} unpaid hours
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs font-medium text-slate-600">Change Order to Bill</div>
                  <div className="mt-1 text-2xl font-extrabold text-emerald-700">
                    {formatCurrency(scopeResult.recommendedChangeOrderFee, 0)}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    At{' '}
                    {formatCurrency(
                      scopeInputs.targetHourlyRate > 0
                        ? scopeInputs.targetHourlyRate
                        : scopeResult.plannedHourlyRate,
                      0
                    )}
                    /hr
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                disabled={scopeResult.totalExtraHours <= 0}
                onClick={handleCopyChangeOrderEmail}
                className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-sm transition ${
                  scopeResult.totalExtraHours <= 0
                    ? 'cursor-not-allowed bg-slate-200 text-slate-500'
                    : 'cursor-pointer bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {scopeResult.totalExtraHours <= 0 ? (
                  <span>Add Extra Revisions or Calls Above to Draft Change Order</span>
                ) : copiedEmail ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    <span>Copied Polite Change-Order Email!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Copy Polite Change-Order Email Template</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleUseScopeInQuote}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <span>Prevent This Next Time → Create Protected Quote PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: QUOTE PDF GENERATOR */}
      {activeTab === 'quote' && (
        <form onSubmit={handleDownloadPdf} className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Anti-Scope-Creep Quote PDF</h2>
              <p className="mt-1 text-sm text-slate-600">
                Generates a clean, selectable vector PDF directly in your browser. Zero server
                uploads, zero watermarks blocking your text.
              </p>
            </div>

            {hasNonLatinPdfWarning && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Heads up: Built-in vector PDF font supports English &amp; Western European letters
                  best. Special characters/diacritics outside Latin-1 may not render cleanly in the
                  downloaded PDF.
                </span>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="freelancerName" className="text-xs font-semibold text-slate-700">
                  Your Name or Studio
                </label>
                <input
                  id="freelancerName"
                  type="text"
                  placeholder="Alex Rivera Studio"
                  value={quoteData.freelancerName}
                  onChange={(e) => updateQuote({ freelancerName: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="freelancerEmail" className="text-xs font-semibold text-slate-700">
                  Your Email
                </label>
                <input
                  id="freelancerEmail"
                  type="email"
                  placeholder="alex@studio.com"
                  value={quoteData.freelancerEmail}
                  onChange={(e) => updateQuote({ freelancerEmail: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="clientName" className="text-xs font-semibold text-slate-700">
                  Client Name / Company
                </label>
                <input
                  id="clientName"
                  type="text"
                  placeholder="Acme Corp"
                  value={quoteData.clientName}
                  onChange={(e) => updateQuote({ clientName: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="projectTitle" className="text-xs font-semibold text-slate-700">
                  Project Title
                </label>
                <input
                  id="projectTitle"
                  type="text"
                  value={quoteData.projectTitle}
                  onChange={(e) => updateQuote({ projectTitle: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="projectSummary" className="text-xs font-semibold text-slate-700">
                Deliverables Summary
              </label>
              <textarea
                id="projectSummary"
                rows={2}
                value={quoteData.projectSummary}
                onChange={(e) => updateQuote({ projectSummary: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label htmlFor="quoteAmount" className="text-xs font-semibold text-slate-700">
                  Total Quote ($)
                </label>
                <input
                  id="quoteAmount"
                  type="number"
                  min={0}
                  step="any"
                  placeholder="0"
                  value={quoteData.quoteAmount === 0 ? '' : quoteData.quoteAmount}
                  onChange={(e) => updateQuote({ quoteAmount: parseNumInput(e.target.value) })}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-bold text-emerald-700 focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="quoteHours" className="text-xs font-semibold text-slate-700">
                  Est. Hours
                </label>
                <input
                  id="quoteHours"
                  type="number"
                  min={1}
                  step="any"
                  placeholder="1"
                  value={quoteData.estimatedHours === 0 ? '' : quoteData.estimatedHours}
                  onChange={(e) => updateQuote({ estimatedHours: parseNumInput(e.target.value) })}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="validDays" className="text-xs font-semibold text-slate-700">
                  Valid (Days)
                </label>
                <input
                  id="validDays"
                  type="number"
                  min={1}
                  max={365}
                  step={1}
                  placeholder="14"
                  value={quoteData.validDays === 0 ? '' : quoteData.validDays}
                  onChange={(e) => updateQuote({ validDays: parseNumInput(e.target.value) })}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="includedRevisions" className="text-xs font-semibold text-slate-700">
                  Included Revision Rounds
                </label>
                <input
                  id="includedRevisions"
                  type="number"
                  min={0}
                  max={20}
                  step={1}
                  placeholder="0"
                  value={quoteData.includedRevisions === 0 ? '' : quoteData.includedRevisions}
                  onChange={(e) =>
                    updateQuote({ includedRevisions: parseNumInput(e.target.value) })
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="extraRevisionRate" className="text-xs font-semibold text-slate-700">
                  Extra Revision / Change-Order Rate ($/hr)
                </label>
                <input
                  id="extraRevisionRate"
                  type="number"
                  min={0}
                  step="any"
                  placeholder="0"
                  value={
                    quoteData.extraRevisionHourlyRate === 0 ? '' : quoteData.extraRevisionHourlyRate
                  }
                  onChange={(e) =>
                    updateQuote({ extraRevisionHourlyRate: parseNumInput(e.target.value) })
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="paymentTerms" className="text-xs font-semibold text-slate-700">
                Payment Terms
              </label>
              <select
                id="paymentTerms"
                value={quoteData.paymentTerms}
                onChange={(e) => updateQuote({ paymentTerms: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
              >
                {PAYMENT_TERM_OPTIONS.map((term) => (
                  <option key={term} value={term}>
                    {term}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Quote Preview + Download CTA */}
          <div className="flex flex-col justify-between space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-700">
                  Live PDF Preview
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  100% Local
                </span>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-md">
                <div className="bg-slate-900 px-5 py-4 text-white">
                  <div className="text-[10px] font-bold tracking-wider text-emerald-400">
                    PROJECT QUOTE &amp; SCOPE AGREEMENT
                  </div>
                  <div className="mt-1 truncate text-base font-bold">
                    {quoteData.freelancerName.trim() || 'Independent Freelancer'}
                  </div>
                  {quoteData.freelancerEmail && (
                    <div className="truncate text-[11px] text-slate-300">
                      {quoteData.freelancerEmail}
                    </div>
                  )}
                </div>

                <div className="space-y-3 p-5 text-xs">
                  <div className="flex justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Prepared For
                      </div>
                      <div className="truncate font-bold text-slate-900">
                        {quoteData.clientName.trim() || 'Valued Client'}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Total Quote
                      </div>
                      <div className="text-base font-extrabold text-emerald-700">
                        {formatCurrency(quoteData.quoteAmount, 2)}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-slate-100 p-3">
                    <div className="break-words font-bold text-slate-900">
                      {quoteData.projectTitle.trim() || 'Project Scope & Delivery'}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-600">
                      Est. {quoteData.estimatedHours} hrs • Includes up to{' '}
                      {quoteData.includedRevisions} revision{' '}
                      {quoteData.includedRevisions === 1 ? 'round' : 'rounds'}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-700">
                    <div className="font-bold text-slate-900">Scope Protection Clause</div>
                    <p className="mt-1">
                      Includes up to <strong>{quoteData.includedRevisions}</strong> revision rounds.
                      Extra rounds or out-of-scope requests are billed as a Change Order at{' '}
                      <strong>{formatCurrency(quoteData.extraRevisionHourlyRate, 0)}/hr</strong>.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-sky-700"
            >
              {pdfDownloaded ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>PDF Downloaded!</span>
                </>
              ) : (
                <>
                  <FileDown className="h-4 w-4" />
                  <span>Download Vector Quote PDF (Free)</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
