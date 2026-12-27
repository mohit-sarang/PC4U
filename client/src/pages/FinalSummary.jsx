import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { BUILD_SLOTS } from '../data/constants';
import { checkBuildCompatibility } from '../utils/compatibility.js';
import { SAVED_BUILDS_KEY, readSavedBuilds } from '../data/prebuilts.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useBuild } from '../context/BuildContext.jsx';

export default function FinalSummary({ build, totalPrice, totalWattage }) {
  const navigate = useNavigate();
  const { token, isAuthenticated, user } = useAuth();
  const {
    activeBuildName,
    setActiveBuildName,
    activeSavedBuildId,
    setActiveSavedBuildId,
  } = useBuild();
  const { errorCount } = checkBuildCompatibility(build);
  const isSaved = Boolean(activeSavedBuildId);
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' });

  const stageRef = useRef(null);
  const receiptRef = useRef(null);
  const nameInputRef = useRef(null);
  const [metrics, setMetrics] = useState({ scale: 1, w: 0, h: 0 });
  const [buildId] = useState(() => Math.random().toString(36).substring(2, 10).toUpperCase());
  const [nameError, setNameError] = useState('');
  const [saveState, setSaveState] = useState('idle');
  const [publishState, setPublishState] = useState('idle');
  const [publishedBuildId, setPublishedBuildId] = useState(null);

  useEffect(() => {
    const updateScale = () => {
      if (!stageRef.current || !receiptRef.current) return;
      const availW = stageRef.current.clientWidth;
      const availH = stageRef.current.clientHeight;
      const naturalW = receiptRef.current.offsetWidth;
      const naturalH = receiptRef.current.offsetHeight;
      if (!availW || !availH || !naturalW || !naturalH) return;

      const nextScale = Math.min(1, availW / naturalW, availH / naturalH);
      setMetrics({
        scale: nextScale,
        w: Math.round(naturalW * nextScale),
        h: Math.round(naturalH * nextScale),
      });
    };

    updateScale();

    let observer;
    if (typeof ResizeObserver !== 'undefined' && stageRef.current) {
      observer = new ResizeObserver(updateScale);
      observer.observe(stageRef.current);
    }
    window.addEventListener('resize', updateScale);

    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, [build]);

  // Native browser print command (users can save as PDF from here)
  const handlePrint = () => {
    window.print();
  };

  const handleSave = async () => {
    if (!isAuthenticated || !token) {
      setNameError('Sign in to save builds to your Profile.');
      return;
    }

    // Unsave toggle flow
    if (activeSavedBuildId) {
      setSaveState('removing');
      setNameError('');

      try {
        const res = await fetch(`http://localhost:5000/api/builds/saved/${activeSavedBuildId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData?.error || `Failed to remove (HTTP ${res.status}).`);
        }
        setActiveSavedBuildId(null);
        setSaveState('removed');
      } catch (err) {
        setSaveState('idle');
        setNameError(err?.message || 'Failed to remove saved build.');
      }
      return;
    }

    // Save flow
    const trimmedName = activeBuildName.trim();
    if (!trimmedName) {
      setNameError('Enter a build name before saving.');
      nameInputRef.current?.focus();
      return;
    }

    const selectedItems = Object.entries(build || {})
      .filter(([, item]) => item !== null && item !== undefined)
      .reduce((acc, [slotId, item]) => {
        acc[slotId] = item;
        return acc;
      }, {});

    setSaveState('saving');
    setNameError('');

    try {
      const res = await fetch('http://localhost:5000/api/builds/saved', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: trimmedName,
          components: selectedItems,
          totalPrice,
          estimatedWattage: totalWattage,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || `Failed to save (HTTP ${res.status}).`);
      }
      const data = await res.json().catch(() => ({}));
      const newId = data?._id || data?.build?._id || data?.savedBuild?._id || null;
      setActiveSavedBuildId(newId ? String(newId) : null);

      const savedEntry = {
        id: String(newId || `saved-${Date.now()}`),
        name: trimmedName,
        builder: user?.name || 'MOHIT',
        rating: 5.0,
        ratingCount: 1,
        components: selectedItems,
        totalPrice,
        totalWattage,
        publishedAt: new Date().toISOString(),
      };
      try {
        const existing = readSavedBuilds();
        localStorage.setItem(SAVED_BUILDS_KEY, JSON.stringify([savedEntry, ...existing]));
      } catch {
        // Ignore localStorage write errors
      }
      setSaveState('saved');
    } catch (err) {
      setSaveState('idle');
      setNameError(err?.message || 'Failed to save build.');
    }
  };

  const handlePublish = async () => {
    const trimmedName = activeBuildName.trim();
    if (!trimmedName) {
      setNameError('Enter a build name before publishing.');
      nameInputRef.current?.focus();
      return;
    }

    const selectedItems = Object.entries(build || {})
      .filter(([, item]) => item !== null && item !== undefined)
      .reduce((acc, [slotId, item]) => {
        acc[slotId] = item;
        return acc;
      }, {});

    const payload = {
      name: trimmedName,
      title: trimmedName,
      components: selectedItems,
      totalPrice,
      totalWattage,
      publishedAt: new Date().toISOString(),
    };

    setPublishState('publishing');
    setNameError('');

    try {
      const res = await fetch('http://localhost:5000/api/prebuilts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || `Failed to publish (HTTP ${res.status}).`);
      }
      const data = await res.json().catch(() => ({}));
      setPublishedBuildId(data?.id || data?._id || null);
      setPublishState('published');
    } catch (err) {
      setPublishState('idle');
      setNameError(err?.message || 'Failed to publish build.');
    }
  };

  return (
    <main className="w-full md:h-[calc(100vh-64px)] md:overflow-hidden grid grid-cols-1 md:grid-cols-[1.15fr_1fr] print:block print:h-auto print:overflow-visible print:w-full print:max-w-none print:p-0 print:m-0 bg-white text-black">

      {/* LEFT HALF: STUDIO PAPER STAGE */}
      <div className="bg-[#F6F6F6] border-b md:border-b-0 md:border-r border-gray-200 h-full min-h-0 flex items-center justify-center p-6 md:p-8 print:bg-white print:border-0 print:p-0">
        <div
          ref={stageRef}
          className="w-full h-full min-h-0 flex items-center justify-center print:block print:h-auto print:w-auto"
        >
          <div
            style={metrics.w && metrics.h ? { width: metrics.w, height: metrics.h } : undefined}
            className="relative shrink-0 print:!w-auto print:!h-auto"
          >
            <div
              ref={receiptRef}
              style={{ transform: `scale(${metrics.scale})`, transformOrigin: 'top left' }}
              className="w-[672px] print:!transform-none print:w-full"
            >
              {/* PRINT-FRIENDLY MANIFEST CONTAINER (PHYSICAL A4 ASPECT RATIO — INTERNALS UNTOUCHED) */}
              <div
                id="printable-receipt"
                className="w-full max-w-2xl min-h-[842px] border border-black p-8 flex flex-col bg-white print:w-[794px] print:max-w-[794px] print:min-h-[842px] print:p-8 print:flex print:flex-col print:border print:border-black print:bg-white print:mx-auto"
              >

                {/* ELEMENT 1: TOP HEADER (CAP-HEIGHT ALIGNMENT, STRICT DOM ORDER) */}
                <div className="flex justify-between items-start print:flex print:justify-between print:items-start">
                  <h1 className="text-5xl font-black uppercase tracking-tighter leading-none mt-0">
                    PC4U.
                  </h1>
                  <div className="text-right flex flex-col font-mono text-xs font-bold text-black uppercase tracking-widest leading-tight mt-1 print:text-right print:flex print:flex-col">
                    <span>ID: {buildId}</span>
                    <span>BUILDER: MOHIT</span>
                    <span>DATE: {date}</span>
                  </div>
                </div>

                {/* ELEMENT 2: CENTERED BUILD SUMMARY */}
                <div className="border-y-2 border-black py-3 my-6 text-center text-sm font-black uppercase tracking-[0.1em] text-black font-sans print:my-6 print:border-y-2">
                  BUILD SUMMARY
                </div>

                {/* ELEMENT 3: THE COMPONENT TABLE */}
                <div className="w-full">
                  {/* TABLE HEADER (SOLID 1PX SEPARATOR) */}
                  <div className="grid grid-cols-[1fr_2fr_1fr] print:grid print:grid-cols-[1fr_2fr_1fr] border-b border-gray-400 pb-2 mb-2 text-xs font-bold text-black uppercase tracking-wider font-sans">
                    <span className="text-left">CATEGORY</span>
                    <span className="text-left">ITEM</span>
                    <span className="text-right">PRICE</span>
                  </div>

                  {/* TABLE ROWS (DOTTED LINES) */}
                  <div>
                    {BUILD_SLOTS.map((slot) => {
                      const item = build[slot.id];
                      if (!item) return null; // Skip empty slots

                      return (
                        <div key={slot.id} className="grid grid-cols-[1fr_2fr_1fr] print:grid print:grid-cols-[1fr_2fr_1fr] border-b border-dotted border-gray-400 py-3 items-center">
                          <div className="text-xs font-bold text-gray-500 uppercase tracking-wider font-sans">
                            {slot.name}
                          </div>
                          <div className="truncate pr-2">
                            <span className="text-sm font-black text-black uppercase font-sans">{item.brand}</span>{' '}
                            <span className="text-sm font-medium text-gray-500 uppercase font-sans">{item.name}</span>
                          </div>
                          <div className="text-right text-sm font-bold text-black tabular-nums font-sans">
                            ₹{item.price.toLocaleString('en-IN')}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* ELEMENT 4: FLEX SPACER (Forces totals to bottom of A4 document) */}
                <div className="flex-1 print:flex-1"></div>

                {/* ELEMENT 5: THE TOTALS BLOCK (SOLID BLACK DIVIDER AT DOCUMENT BOTTOM) */}
                <div className="border-t-2 border-black pt-4 flex justify-between items-baseline print:flex print:justify-between print:items-baseline">
                  <span className="text-xs font-bold text-gray-500 uppercase tracking-wider font-sans">
                    EST. WATTAGE: {totalWattage} W
                  </span>
                  <span className="text-2xl font-extrabold text-black tabular-nums tracking-tight font-sans">
                    TOTAL: ₹{totalPrice.toLocaleString('en-IN')}
                  </span>
                </div>

              </div>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT HALF: CLEAN WHITE ACTION PANEL */}
      <div className="bg-white h-full flex items-center justify-center px-8 md:px-14 py-8 print:hidden">
        <div className="w-full max-w-[480px] flex flex-col tracking-normal">
          {/* TOP BACK ACTION */}
          <button
            onClick={() => navigate('/')}
            className="group self-start inline-flex items-center gap-2 text-sm font-bold uppercase tracking-normal text-gray-500 hover:text-black transition-colors cursor-pointer mb-8"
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
            <span>EDIT BUILD</span>
          </button>

          {/* INLINE BUILD NAME FIELD */}
          <div>
            <label
              htmlFor="build-name"
              className="block text-xs font-bold uppercase tracking-normal text-black mb-2"
            >
              BUILD NAME
            </label>
            <input
              id="build-name"
              ref={nameInputRef}
              type="text"
              maxLength={48}
              value={activeBuildName}
              onChange={(e) => {
                const nextVal = e.target.value;
                if (activeSavedBuildId && nextVal !== activeBuildName) {
                  setActiveSavedBuildId(null);
                }
                setActiveBuildName(nextVal);
                if (nameError) setNameError('');
                if (saveState !== 'idle') setSaveState('idle');
                if (publishState === 'published') setPublishState('idle');
              }}
              placeholder="Enter build name"
              className="w-full h-12 px-4 border border-black bg-white text-base font-medium text-black placeholder:text-gray-400 tracking-normal focus:outline-none"
            />
            {nameError ? (
              <p className="mt-2 text-xs font-mono text-black tracking-normal">
                ▲ {nameError}
              </p>
            ) : saveState === 'removed' ? (
              <p className="mt-2 text-xs font-mono text-gray-600 tracking-normal">
                Removed from Saved Builds.
              </p>
            ) : saveState === 'saved' ? (
              <div className="mt-2 text-xs font-mono text-gray-600 tracking-normal flex items-center justify-between">
                <span>Saved to Profile.</span>
                <button
                  type="button"
                  onClick={() => navigate('/profile?tab=builds')}
                  className="underline text-black font-bold cursor-pointer"
                >
                  View →
                </button>
              </div>
            ) : publishState === 'published' ? (
              <div className="mt-2 text-xs font-mono text-gray-600 tracking-normal flex items-center justify-between">
                <span>Published to Pre-Builts.</span>
                <button
                  type="button"
                  onClick={() => navigate(publishedBuildId ? `/prebuilts/${publishedBuildId}` : '/prebuilts')}
                  className="underline text-black font-bold cursor-pointer"
                >
                  View →
                </button>
              </div>
            ) : null}
          </div>

          <div className="border-b border-black my-6" />

          {/* PRIMARY & SECONDARY ACTION STACK */}
          <button
            onClick={() => navigate('/checkout')}
            className="w-full h-12 bg-white text-black border border-black text-sm font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center"
          >
            PROCEED TO CHECKOUT
          </button>

          <button
            onClick={() => navigate('/review')}
            className="mt-3 w-full h-12 px-4 bg-white text-black border border-black text-sm font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center"
          >
            {errorCount > 0
              ? `REVIEW PC  •  ▲ ${errorCount} ${errorCount === 1 ? 'ISSUE' : 'ISSUES'}`
              : 'REVIEW PC'}
          </button>

          <div className="grid grid-cols-3 gap-3 mt-3">
            <button
              type="button"
              onClick={handleSave}
              disabled={saveState === 'saving' || saveState === 'removing'}
              title={isSaved ? 'Remove from Saved Builds' : 'Save build to your Profile'}
              className="h-12 w-full px-2 bg-white text-black border border-black text-sm font-black uppercase tracking-normal whitespace-nowrap hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill={isSaved ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="square"
                strokeLinejoin="miter"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
              </svg>
              <span>
                {saveState === 'saving'
                  ? 'SAVING...'
                  : saveState === 'removing'
                    ? 'REMOVING...'
                    : isSaved
                      ? 'SAVED'
                      : 'SAVE'}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              title="Export A4 PDF Summary"
              className="h-12 w-full px-2 bg-white text-black border border-black text-sm font-black uppercase tracking-normal whitespace-nowrap hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="square"
                strokeLinejoin="miter"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                <path d="M12 3v12" />
                <path d="M7 10l5 5 5-5" />
                <path d="M4 20h16" />
              </svg>
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={handlePublish}
              disabled={publishState === 'publishing'}
              title="Publish build to Pre-Builts"
              className="h-12 w-full px-2 bg-white text-black border border-black text-sm font-black uppercase tracking-normal whitespace-nowrap hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="square"
                strokeLinejoin="miter"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M3.6 9h16.8" />
                <path d="M3.6 15h16.8" />
                <path d="M12 3a14 14 0 0 1 0 18" />
                <path d="M12 3a14 14 0 0 0 0 18" />
              </svg>
              <span>
                {publishState === 'publishing'
                  ? 'PUBLISHING...'
                  : publishState === 'published'
                    ? 'PUBLISHED'
                    : 'PUBLISH'}
              </span>
            </button>
          </div>
        </div>
      </div>

    </main>
  );
}
