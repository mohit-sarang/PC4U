import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { checkBuildCompatibility, analyzeBuildBalance } from '../utils/compatibility.js';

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
  const coolerErr = findIssue('cooler', 'mounting conflict');
  const coolerRow = coolerErr
    ? { title: 'CPU Cooler', status: 'error', detail: coolerErr.message }
    : cpu && cooler
      ? {
        title: 'CPU Cooler',
        status: 'pass',
        detail: `${cooler.name} supports ${cpu.specs?.socket || cpu.socketType || 'CPU'} mounting.`,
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
  const gpuWarn = findIssue('gpu', 'dedicated gpu required');
  const gpuRow = gpuWarn
    ? { title: 'Graphics', status: 'warning', detail: gpuWarn.message }
    : gpu
      ? {
        title: 'Graphics',
        status: 'pass',
        detail: `${gpu.brand} ${gpu.name} provides dedicated display output.`,
      }
      : cpu?.specs?.integratedGraphics
        ? {
          title: 'Graphics',
          status: 'pass',
          detail: `${cpu.name} includes integrated graphics output.`,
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
  const [auditError, setAuditError] = useState(null);

  const aiAudit =
    auditRecord && auditRecord.buildKey === currentBuildKey ? auditRecord.data : null;

  const [qaHistory, setQaHistory] = useState([]);
  const [questionInput, setQuestionInput] = useState('');
  const [askLoading, setAskLoading] = useState(false);
  const [askError, setAskError] = useState(null);

  const handleRunAudit = async () => {
    setAuditLoading(true);
    setAuditError(null);
    const snapshotKey = currentBuildKey;

    try {
      const res = await fetch('http://localhost:5000/api/review-pc/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          build,
          compatibility: compat,
          balance,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.code === 'MISSING_API_KEY') {
          throw new Error('AI review is offline — add GEMINI_API_KEY to server/.env and restart the server.');
        }
        throw new Error(formatApiError(data?.error, `Request failed (HTTP ${res.status}).`));
      }
      setAuditRecord({ buildKey: snapshotKey, data });
    } catch (err) {
      setAuditError(formatApiError(err.message, 'Unable to reach the AI review service.'));
    } finally {
      setAuditLoading(false);
    }
  };

  const submitQuestion = async (rawQuestion) => {
    const trimmed = String(rawQuestion || '').trim();
    if (!trimmed || askLoading) return;

    setAskLoading(true);
    setAskError(null);
    setQuestionInput('');

    try {
      const res = await fetch('http://localhost:5000/api/review-pc/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          build,
          compatibility: compat,
          question: trimmed,
          history: qaHistory,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.code === 'MISSING_API_KEY') {
          throw new Error('AI advisor is offline — add GEMINI_API_KEY to server/.env and restart the server.');
        }
        throw new Error(formatApiError(data?.error, `Request failed (HTTP ${res.status}).`));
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

  if (filledCount < 2) {
    return (
      <main className="w-full max-w-5xl mx-auto px-6 pt-10 pb-16 bg-white text-black">
        <div className="border border-black p-10 text-center bg-white">
          <p className="text-sm text-gray-600 mb-6">
            Select at least 2 components in Build Space to review your build.
          </p>
          <button
            onClick={() => navigate('/')}
            className="bg-white text-black border border-black px-6 py-3 text-xs font-bold uppercase tracking-widest hover:bg-black hover:text-white transition-colors cursor-pointer"
          >
            GO TO BUILD SPACE
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="w-full max-w-5xl mx-auto px-6 pt-10 pb-16 bg-white text-black">
      {/* HEADER */}
      <header className="flex flex-wrap justify-between items-end gap-4 pb-6 border-b border-black">
        <h1 className="text-3xl md:text-4xl font-black uppercase tracking-tight leading-none text-black">
          REVIEW PC
        </h1>

        <div className="flex flex-col items-end text-right">
          <span className="text-3xl font-black tabular-nums leading-none text-black">
            ₹{totalPrice.toLocaleString('en-IN')}
          </span>
          <span className="font-mono text-xs text-gray-500 uppercase tracking-wider mt-1.5 tabular-nums">
            EST. WATTAGE: {compat.estimatedWattage} W
          </span>
        </div>
      </header>

      {/* CLEAN 3-COLUMN SUMMARY STRIP */}
      <section className="grid grid-cols-1 sm:grid-cols-3 border-b border-gray-200 py-6 gap-6 items-start">
        <div>
          <span className="block text-[11px] font-bold uppercase tracking-widest text-gray-400">
            COMPATIBILITY
          </span>
          <span className="block text-xl font-black text-black mt-1 tabular-nums">
            {compat.errorCount === 0
              ? 'Pass'
              : `${compat.errorCount} ${compat.errorCount === 1 ? 'Issue' : 'Issues'}`}
          </span>
          <span className="block text-xs text-gray-500 mt-0.5">
            {compat.errorCount === 0 ? 'All checks cleared' : 'Action needed'}
          </span>
        </div>

        <div>
          <span className="block text-[11px] font-bold uppercase tracking-widest text-gray-400">
            PARTS
          </span>
          <span className="block text-xl font-black text-black mt-1 tabular-nums">
            {filledCount} / 8
          </span>
          <span className="block text-xs text-gray-500 mt-0.5 tabular-nums">
            Balance score: {balance.score}/100
          </span>
        </div>

        <div>
          <span className="block text-[11px] font-bold uppercase tracking-widest text-gray-400">
            POWER
          </span>
          <span className="block text-xl font-black text-black mt-1 tabular-nums">
            {compat.estimatedWattage} W
          </span>
          <span className="block text-xs text-gray-500 mt-0.5 tabular-nums">
            {psuWattage ? `${psuWattage} W PSU` : 'No PSU selected'}
          </span>
        </div>
      </section>

      {/* SECTION 1: COMPATIBILITY */}
      <section className="pt-8">
        <h2 className="text-base font-black uppercase tracking-[0 em] mb-4 text-black">
          COMPATIBILITY
        </h2>

        <div className="divide-y divide-gray-200">
          {checklist.map((row) => {
            const marker = STATUS_SYMBOL[row.status];
            return (
              <div
                key={row.title}
                className="flex items-center justify-between gap-6 py-4"
              >
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-bold text-black">
                    {row.title}
                  </span>
                  <p className="text-sm text-gray-500 leading-relaxed mt-0.5">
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

      {/* SECTION 2: BALANCE */}
      <section className="border-t border-black pt-8 mt-10">
        <div className="flex justify-between items-baseline mb-4 gap-4">
          <h2 className="text-base font-black uppercase tracking-[0em] text-black">
            BALANCE
          </h2>
          <span className="text-xs font-medium uppercase tracking-wider text-gray-500">
            {balance.tier}
          </span>
        </div>

        <div className="mb-5">
          <div className="h-1.5 w-full bg-gray-200 mb-2">
            <div
              className="bg-black h-full transition-all duration-300"
              style={{ width: `${balance.score}%` }}
            />
          </div>
          <span className="text-xs text-gray-500 tabular-nums">
            {balance.score} / 100
          </span>
        </div>

        {balance.verdicts.length > 0 && (
          <ul className="space-y-2 text-sm text-gray-700 leading-relaxed">
            {balance.verdicts.map((line, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="text-gray-400 shrink-0">•</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* SECTION 3: AI REVIEW */}
      <section className="border-t border-black pt-8 mt-10">
        <div className="flex justify-between items-center mb-5 gap-4">
          <h2 className="text-base font-black uppercase tracking-[0em] text-black">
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

        {auditLoading ? (
          <p className="text-sm text-gray-500 animate-pulse">
            Analyzing your build...
          </p>
        ) : auditError ? (
          <div className="text-sm text-gray-700 flex flex-wrap items-center gap-3">
            <span>{auditError}</span>
            <button
              onClick={handleRunAudit}
              className="underline text-black font-medium cursor-pointer"
            >
              Try again
            </button>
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

            <h3 className="text-lg font-bold text-black mb-6">
              {aiAudit.headline}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pb-6 border-b border-gray-200">
              <div>
                <span className="block text-[11px] font-bold uppercase tracking-widest text-gray-400 mb-2">
                  BOTTLENECK
                </span>
                <p className="text-sm text-gray-700 leading-relaxed">
                  {aiAudit.bottleneckAnalysis}
                </p>
              </div>

              <div>
                <span className="block text-[11px] font-bold uppercase tracking-widest text-gray-400 mb-2">
                  GAMING
                </span>
                <p className="text-sm text-gray-700 leading-relaxed">
                  {aiAudit.gamingOutlook}
                </p>
              </div>

              <div>
                <span className="block text-[11px] font-bold uppercase tracking-widest text-gray-400 mb-2">
                  WORK &amp; THERMALS
                </span>
                <p className="text-sm text-gray-700 leading-relaxed">
                  {aiAudit.productivityOutlook}
                </p>
              </div>
            </div>

            {Array.isArray(aiAudit.recommendedSwaps) && aiAudit.recommendedSwaps.length > 0 && (
              <div className="mt-6">
                <span className="block text-[11px] font-bold uppercase tracking-widest text-gray-400 mb-3">
                  SUGGESTED SWAPS
                </span>
                <div className="divide-y divide-gray-200">
                  {aiAudit.recommendedSwaps.map((swap, idx) => (
                    <div key={idx} className="py-3.5">
                      <div>
                        <span className="text-xs text-gray-400 uppercase mr-2">
                          {swap.slot}
                        </span>
                        <span className="text-sm font-bold text-black">
                          {swap.currentPart} → {swap.suggestedChange}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600 mt-1">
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
      </section>

      {/* SECTION 4: ASK ABOUT THIS BUILD */}
      <section className="border-t border-black pt-8 mt-10">
        <h2 className="text-base font-black uppercase tracking-[0em] mb-4 text-black">
          ASK ABOUT THIS BUILD
        </h2>

        <div className="flex flex-wrap gap-2 mb-4">
          {QUICK_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={askLoading}
              onClick={() => submitQuestion(chip)}
              className="border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-700 hover:border-black hover:text-black transition-colors cursor-pointer disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>

        {qaHistory.length > 0 && (
          <div className="space-y-5 my-6">
            {qaHistory.map((turn, idx) => (
              <div key={idx} className="border-b border-gray-200 pb-5">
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

        <form onSubmit={handleAskSubmit} className="flex gap-3">
          <input
            type="text"
            value={questionInput}
            onChange={(e) => setQuestionInput(e.target.value)}
            placeholder="Ask about performance, thermals, or part swaps..."
            className="flex-1 border border-gray-300 focus:border-black px-4 h-11 text-sm text-black placeholder:text-gray-400 focus:outline-none bg-white"
          />
          <button
            type="submit"
            disabled={askLoading || !questionInput.trim()}
            className="h-11 px-6 bg-white text-black border border-black text-xs font-bold uppercase tracking-wider hover:bg-black hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            {askLoading ? 'ASKING...' : 'ASK'}
          </button>
        </form>
      </section>

      {/* BOTTOM NAVIGATION */}
      <div className="flex justify-between items-center pt-10 mt-10 border-t border-gray-200">
        <button
          onClick={() => navigate('/')}
          className="group inline-flex items-center gap-2 border border-black bg-white text-black px-5 py-2.5 text-xs font-bold uppercase tracking-widest hover:bg-black hover:text-white transition-colors cursor-pointer"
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
          className="h-11 px-8 bg-white text-black border border-black text-sm font-black uppercase tracking-wider hover:bg-black hover:text-white transition-colors cursor-pointer"
        >
          PROCEED TO SUMMARY
        </button>
      </div>
    </main>
  );
}
