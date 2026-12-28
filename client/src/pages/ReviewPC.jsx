import { API_URL } from '../utils/api.js';
import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  checkBuildCompatibility,
  analyzeBuildBalance,
  hasIntegratedGraphics,
  hasStockCooler,
} from '../utils/compatibility.js';

const CORE_SLOTS = [
  { id: 'cpu', label: 'PROCESSOR' },
  { id: 'mobo', label: 'MOTHERBOARD' },
  { id: 'ram', label: 'MEMORY' },
  { id: 'storage', label: 'STORAGE' },
  { id: 'psu', label: 'POWER SUPPLY' },
  { id: 'case', label: 'CASE' },
];

const QUICK_PROMPTS = [
  'Cut ₹20k without losing FPS',
  '1440p gaming performance?',
  'What should I upgrade first?',
];

function buildChecklistRows(build = {}, compat) {
  const cpu = build.cpu;
  const mobo = build.mobo;
  const ram = build.ram;
  const gpu = build.gpu;
  const psu = build.psu;
  const casePart = build.case;
  const cooler = build.cooler;

  const findIssue = (slot, keyword) =>
    compat.issues.find(
      (issue) => issue.slots.includes(slot) && issue.message.toLowerCase().includes(keyword.toLowerCase())
    );

  // 1. CPU & Motherboard
  const socketErr = findIssue('cpu', 'socket mismatch');
  const socketRow = socketErr
    ? { title: 'CPU & Motherboard', status: 'error', detail: socketErr.message }
    : cpu && mobo
      ? {
        title: 'CPU & Motherboard',
        status: 'pass',
        detail: `${cpu.name} (${cpu.specs?.socket || cpu.socketType || 'OK'}) matches ${mobo.name} (${mobo.specs?.socket || mobo.socketType || 'OK'}).`,
      }
      : {
        title: 'CPU & Motherboard',
        status: 'pending',
        detail: 'Select both a processor and motherboard to verify socket compatibility.',
      };

  // 2. Memory
  const memErr = findIssue('ram', 'memory mismatch');
  const memRow = memErr
    ? { title: 'Memory', status: 'error', detail: memErr.message }
    : mobo && ram
      ? {
        title: 'Memory',
        status: 'pass',
        detail: `${mobo.name} (${mobo.specs?.memoryType || mobo.memoryType || 'DDR'}) supports ${ram.name}.`,
      }
      : {
        title: 'Memory',
        status: 'pending',
        detail: 'Select both a motherboard and memory kit to verify DDR generation.',
      };

  // 3. Case Clearance
  const caseErr = findIssue('case', 'form factor conflict');
  const caseRow = caseErr
    ? { title: 'Case Clearance', status: 'error', detail: caseErr.message }
    : mobo && casePart
      ? {
        title: 'Case Clearance',
        status: 'pass',
        detail: `${casePart.name} supports ${mobo.specs?.formFactor || mobo.formFactor || 'ATX'} motherboards.`,
      }
      : {
        title: 'Case Clearance',
        status: 'pending',
        detail: 'Select both a motherboard and case to verify fitment.',
      };

  // 4. CPU Cooler
  const coolerErr = findIssue('cooler', 'mounting conflict') || findIssue('cooler', 'cpu cooler required');
  const coolerRow = coolerErr
    ? { title: 'CPU Cooler', status: 'error', detail: coolerErr.message }
    : cpu && cooler
      ? {
        title: 'CPU Cooler',
        status: 'pass',
        detail: `${cooler.name} supports ${cpu.specs?.socket || cpu.socketType || 'CPU'} mounting.`,
      }
      : cpu && !cooler && hasStockCooler(cpu)
        ? {
          title: 'CPU Cooler',
          status: 'pass',
          detail: `Using included stock cooler with ${cpu.name} (aftermarket cooler optional).`,
        }
        : {
          title: 'CPU Cooler',
          status: 'pending',
          detail: 'Select both a processor and cooler to verify bracket support.',
        };

  // 5. Power Supply
  const psuErr = findIssue('psu', 'insufficient power');
  const psuWarn = findIssue('psu', 'low psu headroom');
  const psuWattage = psu?.specs?.psuWattage || 0;
  const psuRow = psuErr
    ? { title: 'Power Supply', status: 'error', detail: psuErr.message }
    : psuWarn
      ? { title: 'Power Supply', status: 'warning', detail: psuWarn.message }
      : psu
        ? {
          title: 'Power Supply',
          status: 'pass',
          detail: `${psuWattage}W PSU comfortably covers the estimated ${compat.estimatedWattage}W draw.`,
        }
        : {
          title: 'Power Supply',
          status: 'pending',
          detail: `No power supply selected yet (estimated draw: ${compat.estimatedWattage} W).`,
        };

  // 6. Graphics
  const gpuErr = findIssue('gpu', 'dedicated gpu required');
  const gpuRow = gpuErr
    ? { title: 'Graphics', status: 'error', detail: gpuErr.message }
    : gpu
      ? {
        title: 'Graphics',
        status: 'pass',
        detail: `${gpu.brand} ${gpu.name} provides dedicated display output.`,
      }
      : cpu && hasIntegratedGraphics(cpu)
        ? {
          title: 'Graphics',
          status: 'pass',
          detail: `Using integrated graphics on ${cpu.name} (dedicated GPU optional).`,
        }
        : {
          title: 'Graphics',
          status: 'pending',
          detail: 'Select a processor or graphics card to verify display output.',
        };

  return [socketRow, memRow, caseRow, coolerRow, psuRow, gpuRow];
}

const STATUS_SYMBOL = {
  pass: { char: '✓', cls: 'text-black' },
  error: { char: '✕', cls: 'text-black font-black' },
  warning: { char: '!', cls: 'text-black font-black' },
  pending: { char: '—', cls: 'text-gray-400' },
};

function formatApiError(rawError, fallbackText) {
  if (!rawError) return fallbackText;
  const text = String(rawError).trim();
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      const clean = parsed?.error?.message || parsed?.message;
      if (clean) return clean;
    } catch {
      return fallbackText;
    }
  }
  return text;
}

export default function ReviewPC({ build = {} }) {
  const navigate = useNavigate();
  const { user, token, authLoading } = useAuth();

  const selectedItems = useMemo(
    () => Object.values(build || {}).filter(Boolean),
    [build]
  );
  const filledCount = selectedItems.length;
  const totalPrice = useMemo(
    () => selectedItems.reduce((sum, item) => sum + (item.price || 0), 0),
    [selectedItems]
  );

  const compat = useMemo(() => checkBuildCompatibility(build), [build]);
  const balance = useMemo(() => analyzeBuildBalance(build), [build]);
  const checklist = useMemo(() => buildChecklistRows(build, compat), [build, compat]);

  const currentBuildKey = useMemo(
    () =>
      Object.entries(build || {})
        .filter(([, item]) => Boolean(item))
        .map(([slot, item]) => `${slot}:${item._id || item.id || item.name}`)
        .sort()
        .join('|'),
    [build]
  );

  const [auditRecord, setAuditRecord] = useState(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditFallback, setAuditFallback] = useState(null);

  const aiAudit =
    auditRecord && auditRecord.buildKey === currentBuildKey ? auditRecord.data : null;

  const [qaHistory, setQaHistory] = useState([]);
  const [questionInput, setQuestionInput] = useState('');
  const [askLoading, setAskLoading] = useState(false);
  const [askError, setAskError] = useState(null);

  const handleRunAudit = async () => {
    if (authLoading || !user || !token) return;
    setAuditLoading(true);
    setAuditFallback(null);
    const snapshotKey = currentBuildKey;

    try {
      const res = await fetch(`${API_URL}/api/review-pc/audit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          build,
          compatibility: compat,
          balance,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.aiAvailable === false || res.status === 429 || res.status === 503 || !res.ok) {
        setAuditFallback({
          status: data?.aiStatus || (res.status === 429 ? 'rate_limited' : 'unavailable'),
          message:
            data?.message ||
            data?.aiMessage ||
            'AI review temporarily unavailable — showing hardware checks.',
        });
        return;
      }
      setAuditRecord({ buildKey: snapshotKey, data });
    } catch {
      setAuditFallback({
        status: 'unavailable',
        message: 'AI review temporarily unavailable — showing hardware checks.',
      });
    } finally {
      setAuditLoading(false);
    }
  };

  const submitQuestion = async (rawQuestion) => {
    if (authLoading || !user || !token) return;
    const trimmed = String(rawQuestion || '').trim();
    if (!trimmed || askLoading) return;

    setAskLoading(true);
    setAskError(null);
    setQuestionInput('');

    try {
      const res = await fetch(`${API_URL}/api/review-pc/ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          build,
          compatibility: compat,
          question: trimmed,
          history: qaHistory,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.aiAvailable === false || res.status === 429 || res.status === 503 || !res.ok) {
        throw new Error(
          data?.message ||
          formatApiError(data?.error, 'AI review temporarily unavailable — showing hardware checks.')
        );
      }
      setQaHistory((prev) => [...prev, { question: trimmed, answer: data.answer }]);
    } catch (err) {
      setAskError(formatApiError(err.message, 'Unable to reach the AI advisor.'));
    } finally {
      setAskLoading(false);
    }
  };

  const handleAskSubmit = (e) => {
    e.preventDefault();
    submitQuestion(questionInput);
  };

  const psuWattage = build?.psu?.specs?.psuWattage || 0;
  const filledCoreCount = CORE_SLOTS.filter((slot) => Boolean(build?.[slot.id])).length;

  if (authLoading) {
    return <main className="min-h-screen bg-white" />;
  }

  if (!user) {
    return (
      <main className="w-full max-w-5xl mx-auto px-6 pt-10 pb-16 bg-white text-black">
        <div className="pb-3 mb-6 border-b border-black flex items-baseline justify-between gap-4">
          <h1 className="text-lg font-black uppercase tracking-normal text-black">
            REVIEW PC
          </h1>
          <span className="text-xs font-mono uppercase text-gray-500">
            SIGN IN REQUIRED
          </span>
        </div>

        <p className="text-sm font-medium text-black mb-8">
          Sign in to run compatibility checks, power analysis, and AI review on your build. Your selected components will stay intact.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-10 px-6 bg-white text-gray-600 border border-gray-300 text-xs font-bold uppercase tracking-normal hover:border-black hover:text-black transition-colors cursor-pointer"
          >
            RETURN TO BUILD SPACE
          </button>
          <button
            type="button"
            onClick={() =>
              navigate('/login', {
                state: {
                  from: { pathname: '/review' },
                  message: 'Sign in to review your build.',
                },
              })
            }
            className="h-10 px-6 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer"
          >
            SIGN IN
          </button>
        </div>
      </main>
    );
  }

  if (filledCoreCount < 6) {
    return (
      <main className="w-full max-w-5xl mx-auto px-6 pt-10 pb-16 bg-white text-black">
        <div className="pb-3 mb-6 border-b border-black flex items-baseline justify-between gap-4">
          <h1 className="text-lg font-black uppercase tracking-normal text-black">
            COMPLETE YOUR CORE BUILD
          </h1>
          <span className="text-xs font-mono uppercase text-gray-500 tabular-nums">
            {filledCoreCount} / 6 CORE PARTS
          </span>
        </div>

        <p className="text-sm font-medium text-black mb-6 ">
          Select all 6 core components to run a full compatibility, balance, and power review. Graphics card and cooling are optional.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          {CORE_SLOTS.map((slot) => {
            const part = build?.[slot.id];
            if (part) {
              return (
                <div
                  key={slot.id}
                  className="border border-black bg-white p-3 flex flex-col justify-between min-w-0"
                >
                  <span className="text-[10px] font-bold uppercase text-gray-400 truncate">
                    {slot.label}
                  </span>
                  <div className="mt-2 flex items-center justify-between gap-2 min-w-0">
                    <span
                      title={part.name}
                      className="text-xs font-bold uppercase text-black truncate"
                    >
                      {part.name}
                    </span>
                    <span className="text-xs font-bold text-black shrink-0">✓</span>
                  </div>
                </div>
              );
            }

            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => navigate(`/select/${slot.id}`)}
                className="border border-gray-300 hover:border-black bg-white p-3 flex flex-col justify-between text-left transition-colors cursor-pointer min-w-0"
              >
                <span className="text-[10px] font-bold uppercase text-gray-400 truncate">
                  {slot.label}
                </span>
                <span className="mt-2 text-xs font-mono uppercase text-gray-400">
                  MISSING
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-10 px-6 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer"
          >
            RETURN TO BUILD SPACE
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10 pb-16 bg-white text-black">
      {/* PAGE HEADER (2 LINES LEFT, 2 LINES RIGHT) */}
      <header className="flex flex-wrap justify-between items-end gap-4 pb-5 mb-6 border-b border-black">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-3xl md:text-4xl font-black uppercase tracking-tight leading-none text-black">
            REVIEW PC
          </h1>
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-gray-500 tabular-nums">
            {filledCount} / 8 PARTS SELECTED
          </span>
        </div>

        <div className="flex flex-col items-end gap-1.5 text-right">
          <span className="text-3xl md:text-4xl font-black tabular-nums leading-none tracking-tight text-black">
            ₹{totalPrice.toLocaleString('en-IN')}
          </span>
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-gray-500 tabular-nums">
            EST. WATTAGE: {compat.estimatedWattage} W
          </span>
        </div>
      </header>

      {/* UNIFORM MODULAR STACK */}
      <div className="space-y-6">
        {/* MODULE 1: SUMMARY STRIP */}
        <section className="border border-black bg-white grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-black">
          <div className="px-6 py-5 flex flex-col justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-gray-500">
              COMPATIBILITY
            </span>
            <span className="text-2xl font-black text-black mt-1.5 tabular-nums">
              {compat.errorCount === 0
                ? 'Pass'
                : `${compat.errorCount} ${compat.errorCount === 1 ? 'Issue' : 'Issues'}`}
            </span>
            <span className="text-xs text-gray-500 mt-1">
              {compat.errorCount === 0 ? 'All checks cleared' : 'Action needed'}
            </span>
          </div>

          <div className="px-6 py-5 flex flex-col justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-gray-500">
              BALANCE SCORE
            </span>
            <span className="text-2xl font-black tabular-nums text-black mt-1.5">
              {balance.score} / 100
            </span>
            <span className="text-xs text-gray-500 mt-1 tabular-nums">
              {balance.verdicts.length === 0
                ? 'No issues noted'
                : `${balance.verdicts.length} ${balance.verdicts.length === 1 ? 'note' : 'notes'}`}
            </span>
          </div>

          <div className="px-6 py-5 flex flex-col justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-gray-500">
              POWER HEADROOM
            </span>
            <span className="text-2xl font-black tabular-nums text-black mt-1.5">
              {compat.estimatedWattage} W
            </span>
            <span className="text-xs text-gray-500 mt-1 tabular-nums">
              {psuWattage ? `${psuWattage} W PSU` : 'No PSU selected'}
            </span>
          </div>
        </section>

        {/* MODULE 2: COMPATIBILITY */}
        <section className="border border-black bg-white">
          <div className="px-6 py-4 border-b border-black flex justify-between items-center gap-4">
            <h2 className="text-sm md:text-base font-black uppercase tracking-[0em] text-black font-sans">
              COMPATIBILITY
            </h2>
            <span className="font-mono text-xs font-bold uppercase text-gray-500 tabular-nums">
              {compat.errorCount === 0
                ? 'ALL CLEAR'
                : `${compat.errorCount} CONFLICT${compat.errorCount > 1 ? 'S' : ''}`}
            </span>
          </div>

          <div className="divide-y divide-gray-200 px-4 sm:px-6">
            {checklist.map((row) => {
              const marker = STATUS_SYMBOL[row.status];
              return (
                <div
                  key={row.title}
                  className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 sm:gap-6 py-4"
                >
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-sm font-bold text-black">
                      {row.title}
                    </span>
                    <p className="text-sm text-gray-500 leading-relaxed mt-0.5 break-words">
                      {row.detail}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    {row.status !== 'pass' && (
                      <button
                        onClick={() => navigate('/')}
                        className="bg-white text-black border border-black px-3 py-1 text-xs font-bold uppercase tracking-wider hover:bg-black hover:text-white transition-colors cursor-pointer"
                      >
                        FIX
                      </button>
                    )}
                    <span
                      className={`w-6 flex items-center justify-center text-base font-bold ${row.status === 'pending' ? 'text-gray-400' : 'text-black'
                        }`}
                    >
                      {marker.char}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* MODULE 3: BALANCE */}
        <section className="border border-black bg-white">
          <div className="px-6 py-4 border-b border-black flex justify-between items-center gap-4">
            <h2 className="text-sm   md:text-base font-black uppercase tracking-[0em] text-black font-sans">
              BALANCE
            </h2>
            <span className="font-mono text-xs font-bold tabular-nums text-gray-500">
              {balance.score} / 100
            </span>
          </div>

          <div className="p-6">
            <div className="h-2 w-full bg-gray-200 mb-5">
              <div
                className="bg-black h-full transition-all duration-300"
                style={{ width: `${balance.score}%` }}
              />
            </div>

            {balance.verdicts.length > 0 && (
              <ul className="space-y-2.5 text-sm text-gray-500 leading-relaxed">
                {balance.verdicts.map((line, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="text-gray-400 shrink-0">•</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* MODULE 4: AI REVIEW */}
        <section className="border border-black bg-white">
          <div className="px-6 py-4 border-b border-black flex justify-between items-center gap-4">
            <h2 className="text-sm md:text-base font-black uppercase tracking-[0em] text-black font-sans">
              AI REVIEW
            </h2>
            <button
              onClick={handleRunAudit}
              disabled={auditLoading}
              className="h-9 px-5 bg-white text-black border border-black text-xs font-bold uppercase tracking-wider hover:bg-black hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              {auditLoading ? 'ANALYZING...' : aiAudit ? 'REFRESH' : 'RUN REVIEW'}
            </button>
          </div>

          <div className="p-6">
            {auditLoading ? (
              <p className="text-sm text-gray-500 animate-pulse">
                Analyzing your build...
              </p>
            ) : auditFallback ? (
              <div className="border border-gray-300 bg-white px-4 py-3 text-xs font-mono text-gray-600 flex flex-wrap items-center justify-between gap-3">
                <span>▲ {auditFallback.message}</span>
                {auditFallback.status === 'unavailable' && (
                  <button
                    type="button"
                    onClick={handleRunAudit}
                    className="text-[11px] font-bold uppercase text-black underline cursor-pointer"
                  >
                    RETRY
                  </button>
                )}
              </div>
            ) : aiAudit ? (
              <div>
                {aiAudit.source === 'LOCAL_FALLBACK' && (
                  <p className="text-xs text-gray-500 mb-4">
                    AI is busy right now — showing local breakdown.{' '}
                    <button
                      onClick={handleRunAudit}
                      className="underline text-black cursor-pointer"
                    >
                      Try again
                    </button>
                  </p>
                )}

                <h3 className="text-sm md:text-base font-bold text-black leading-snug pb-5 mb-5 border-b border-gray-200">
                  {aiAudit.headline}
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pb-6 border-b border-gray-200">
                  <div>
                    <span className="block text-sm font-bold text-black mb-1.5">
                      Bottleneck
                    </span>
                    <p className="text-sm text-gray-500 leading-relaxed">
                      {aiAudit.bottleneckAnalysis}
                    </p>
                  </div>

                  <div>
                    <span className="block text-sm font-bold text-black mb-1.5">
                      Gaming
                    </span>
                    <p className="text-sm text-gray-500 leading-relaxed">
                      {aiAudit.gamingOutlook}
                    </p>
                  </div>

                  <div>
                    <span className="block text-sm font-bold text-black mb-1.5">
                      Work &amp; Thermals
                    </span>
                    <p className="text-sm text-gray-500 leading-relaxed">
                      {aiAudit.productivityOutlook}
                    </p>
                  </div>
                </div>

                {Array.isArray(aiAudit.recommendedSwaps) && aiAudit.recommendedSwaps.length > 0 && (
                  <div className="pt-6">
                    <span className="block text-xs font-black uppercase tracking-[0.08em] text-black mb-3">
                      SUGGESTED SWAPS
                    </span>
                    <div className="divide-y divide-gray-200">
                      {aiAudit.recommendedSwaps.map((swap, idx) => (
                        <div key={idx} className="py-3.5 first:pt-0 last:pb-0">
                          <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-gray-400">
                            {swap.slot}
                          </span>
                          <span className="block text-sm font-bold uppercase text-black mt-0.5">
                            {swap.currentPart} → {swap.suggestedChange}
                          </span>
                          <p className="text-sm text-gray-500 leading-relaxed mt-1">
                            {swap.reason}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-gray-500">
                Get bottleneck feedback and smarter part swaps for this build.
              </p>
            )}
          </div>
        </section>

        {/* MODULE 5: ASK ABOUT THIS BUILD */}
        <section className="border border-black bg-white">
          <div className="px-6 py-4 border-b border-black flex justify-between items-center gap-4">
            <h2 className="text-sm md:text-base font-black uppercase tracking-[0em] text-black font-sans">
              ASK ABOUT THIS BUILD
            </h2>
          </div>

          <div className="p-4 sm:p-6">
            <div className="flex flex-wrap gap-1.5 sm:gap-2 mb-5">
              {QUICK_PROMPTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={askLoading}
                  onClick={() => submitQuestion(chip)}
                  className="border border-gray-300 bg-white px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium text-gray-700 hover:border-black hover:text-black transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {chip}
                </button>
              ))}
            </div>

            {qaHistory.length > 0 && (
              <div className="divide-y divide-gray-200 mb-5">
                {qaHistory.map((turn, idx) => (
                  <div key={idx} className="py-4 first:pt-0">
                    <p className="text-sm font-bold text-black mb-1.5">
                      {turn.question}
                    </p>
                    <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-line">
                      {turn.answer}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {askError && (
              <p className="text-sm text-gray-700 mb-4">
                {askError}
              </p>
            )}

            <form onSubmit={handleAskSubmit} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="Ask about performance, thermals, or part swaps..."
                className="w-full sm:flex-1 border border-black px-4 h-11 text-sm text-black placeholder:text-gray-400 focus:outline-none bg-white min-w-0"
              />
              <button
                type="submit"
                disabled={askLoading || !questionInput.trim()}
                className="w-full sm:w-auto h-11 px-7 bg-white text-black border border-black text-xs font-black uppercase tracking-wider hover:bg-black hover:text-white transition-colors cursor-pointer disabled:opacity-40"
              >
                {askLoading ? 'ASKING...' : 'ASK'}
              </button>
            </form>
          </div>
        </section>

        {/* BOTTOM ACTION BAR */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 pt-2">
          <button
            onClick={() => navigate('/')}
            className="group w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-6 bg-white text-black border border-black text-xs font-black uppercase tracking-wider hover:bg-black hover:text-white transition-colors cursor-pointer"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="square"
              strokeLinejoin="miter"
              className="w-4 h-4 shrink-0 transition-transform duration-150 group-hover:-translate-x-0.5"
              aria-hidden="true"
            >
              <path d="M19 12H5" />
              <path d="M12 19l-7-7 7-7" />
            </svg>
            <span>BACK TO BUILD SPACE</span>
          </button>

          <button
            onClick={() => navigate('/cart')}
            className="w-full sm:w-auto inline-flex items-center justify-center h-11 px-6 bg-white text-black border border-black text-xs font-black uppercase tracking-wider hover:bg-black hover:text-white transition-colors cursor-pointer"
          >
            PROCEED TO CART
          </button>
        </div>
      </div>
    </main>
  );
}
