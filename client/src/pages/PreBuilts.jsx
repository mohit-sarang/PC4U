import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { BUILD_SLOTS } from '../data/constants.jsx';
import {
  SEED_PREBUILTS,
  normalizeBuild,
  readSavedBuilds,
  toggleSavedBuildInStorage,
} from '../data/prebuilts.js';

const BUDGET_FILTERS = [
  { id: 'ALL', label: 'ALL' },
  { id: 'UNDER_75K', label: 'UNDER ₹75K' },
  { id: '75K_150K', label: '₹75K – ₹1.5L' },
  { id: 'OVER_150K', label: '₹1.5L+' },
];

const SORT_OPTIONS = [
  { id: 'NEWEST', label: 'NEWEST' },
  { id: 'TOP_RATED', label: 'TOP RATED' },
  { id: 'PRICE_ASC', label: 'PRICE: LOW–HIGH' },
];

export default function PreBuilts({ setBuild }) {
  const navigate = useNavigate();
  const [prebuilts, setPrebuilts] = useState(SEED_PREBUILTS);
  const [budgetFilter, setBudgetFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('NEWEST');
  const [savedBuilds, setSavedBuilds] = useState(() => readSavedBuilds());

  useEffect(() => {
    let isMounted = true;

    fetch('http://localhost:5000/api/prebuilts')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!isMounted || !Array.isArray(data) || data.length === 0) return;
        const normalized = data.map(normalizeBuild);
        const existingIds = new Set(normalized.map((b) => b.id));
        const merged = [
          ...normalized,
          ...SEED_PREBUILTS.filter((seed) => !existingIds.has(seed.id)),
        ];
        setPrebuilts(merged);
      })
      .catch(() => {
        // Fallback to SEED_PREBUILTS silently when API is offline or unavailable
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const savedIds = useMemo(
    () => new Set(savedBuilds.map((b) => String(b.id || b._id))),
    [savedBuilds]
  );

  const filteredAndSorted = useMemo(() => {
    const filtered = prebuilts.filter((b) => {
      if (budgetFilter === 'UNDER_75K') return b.totalPrice < 75000;
      if (budgetFilter === '75K_150K') return b.totalPrice >= 75000 && b.totalPrice <= 150000;
      if (budgetFilter === 'OVER_150K') return b.totalPrice > 150000;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'TOP_RATED') return b.rating - a.rating;
      if (sortBy === 'PRICE_ASC') return a.totalPrice - b.totalPrice;
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });
  }, [prebuilts, budgetFilter, sortBy]);

  const handleCustomize = (e, prebuilt) => {
    e.stopPropagation();
    setBuild(prebuilt.components || {});
    navigate('/');
  };

  const handleToggleSave = (e, prebuilt) => {
    e.stopPropagation();
    setSavedBuilds(toggleSavedBuildInStorage(prebuilt));
  };

  const handleBuyPC = (e, prebuilt) => {
    e.stopPropagation();
    const components = prebuilt.components || {};
    setBuild(components);
    const selectedItems = Object.values(components).filter(
      (item) => item !== null && item !== undefined
    );
    try {
      localStorage.setItem('pc4u_build', JSON.stringify(components));
      localStorage.setItem('pc4u_cart', JSON.stringify(selectedItems));
    } catch (err) {
      console.error('Failed to sync build/cart to localStorage', err);
    }
    navigate('/checkout', { state: { from: 'prebuilts', prebuiltName: prebuilt.name } });
  };

  return (
    <main className="w-full max-w-6xl mx-auto px-6 pt-10 pb-20 bg-white text-black">
      {/* PAGE HEADER */}
      <div className="border-b border-black pb-4 mb-6 flex flex-wrap items-baseline justify-between gap-4">
        <h1 className="text-4xl md:text-5xl font-black uppercase tracking-tight text-black">
          PRE-BUILTS
        </h1>
        <span className="font-mono text-xs font-bold uppercase tracking-widest text-gray-500 tabular-nums">
          COMMUNITY CURATED BUILTS [{filteredAndSorted.length}]
        </span>
      </div>

      {/* MINIMAL FILTER & SORT BAR */}
      <div className="flex flex-wrap justify-between items-center gap-4 pb-6 mb-8 border-b border-gray-300">
        <div className="flex flex-wrap items-center gap-2">
          {BUDGET_FILTERS.map((filter) => {
            const isActive = budgetFilter === filter.id;
            return (
              <button
                key={filter.id}
                onClick={() => setBudgetFilter(filter.id)}
                className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer ${isActive
                  ? 'bg-black text-white border-black'
                  : 'bg-white text-black border-gray-300 hover:border-black'
                  }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {SORT_OPTIONS.map((option) => {
            const isActive = sortBy === option.id;
            return (
              <button
                key={option.id}
                onClick={() => setSortBy(option.id)}
                className={`px-3 py-1.5 text-xs font-mono font-bold uppercase tracking-wider border transition-colors cursor-pointer ${isActive
                  ? 'bg-black text-white border-black'
                  : 'bg-white text-black border-gray-300 hover:border-black'
                  }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* PRE-BUILTS LIST */}
      {filteredAndSorted.length === 0 ? (
        <div className="border border-black p-12 text-center bg-white">
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-gray-500">
            NO PRE-BUILTS MATCH THIS BUDGET FILTER.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {filteredAndSorted.map((prebuilt) => {
            const isSaved = savedIds.has(prebuilt.id);

            return (
              <article
                key={prebuilt.id}
                onClick={() => navigate(`/prebuilts/${prebuilt.id}`, { state: { prebuilt } })}
                className="border border-black bg-white cursor-pointer hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-shadow"
              >
                {/* CARD HEADER */}
                <div className="px-6 py-4 border-b border-black flex justify-between items-center gap-4">
                  <div className="flex items-baseline gap-3">
                    <h2 className="text-lg font-black uppercase tracking-tight text-black">
                      {prebuilt.name}
                    </h2>
                    <span className="font-mono text-xs font-bold text-gray-500 tracking-wider">
                      by {String(prebuilt.builder).toUpperCase()}
                    </span>
                  </div>

                  <span className="font-mono text-xs font-bold text-black tabular-nums shrink-0">
                    ★ {prebuilt.rating.toFixed(1)}
                  </span>
                </div>

                {/* MIDDLE 8-COMPONENT STRIP */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 divide-x divide-y lg:divide-y-0 divide-gray-200 border-b border-black">
                  {BUILD_SLOTS.map((slot) => {
                    const item = prebuilt.components?.[slot.id];
                    const slotLabel = slot.id === 'ram' ? 'RAM' : slot.name;
                    const tooltip = item
                      ? `${item.brand} ${item.name} — ₹${item.price.toLocaleString('en-IN')}`
                      : `${slotLabel} — NOT INCLUDED`;

                    return (
                      <div
                        key={slot.id}
                        title={tooltip}
                        className="p-3 flex flex-col justify-between bg-white min-w-0"
                      >
                        <div className="aspect-square w-full border border-gray-300 p-2 mb-2 flex items-center justify-center bg-white">
                          {item?.imageURL ? (
                            <img
                              src={item.imageURL}
                              alt={`${item.brand} ${item.name}`}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <span className="text-[10px] font-mono font-bold text-gray-400">
                              N/A
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider truncate">
                            {slotLabel}
                          </span>
                          <span className="text-xs font-black text-black uppercase truncate">
                            {item?.brand || '—'}
                          </span>
                          <span className="text-[11px] font-medium text-gray-600 uppercase truncate">
                            {item?.name || 'UNASSIGNED'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* CARD ACTION FOOTER */}
                <div className="px-6 py-4 bg-white flex flex-wrap justify-between items-center gap-4">
                  <div className="flex items-baseline gap-4">
                    <span className="text-xl md:text-2xl font-extrabold text-black tabular-nums tracking-tight">
                      ₹{prebuilt.totalPrice.toLocaleString('en-IN')}
                    </span>
                    <span className="text-gray-300">|</span>
                    <span className="font-mono text-xs font-bold text-gray-500 uppercase tracking-wider tabular-nums">
                      EST. {prebuilt.totalWattage} W
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={(e) => handleToggleSave(e, prebuilt)}
                      title={isSaved ? 'Saved to Builds' : 'Save Build'}
                      aria-label="Save Build"
                      className="w-11 h-11 flex items-center justify-center bg-white text-black border border-black hover:bg-black hover:text-white transition-colors cursor-pointer"
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill={isSaved ? 'currentColor' : 'none'}
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="square"
                        strokeLinejoin="miter"
                      >
                        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                      </svg>
                    </button>

                    <button
                      onClick={(e) => handleCustomize(e, prebuilt)}
                      title="Customize in Build Space"
                      aria-label="Customize in Build Space"
                      className="w-11 h-11 flex items-center justify-center bg-white text-black border border-black hover:bg-black hover:text-white transition-colors cursor-pointer"
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="square"
                        strokeLinejoin="miter"
                      >
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                      </svg>
                    </button>

                    <button
                      onClick={(e) => handleBuyPC(e, prebuilt)}
                      className="h-11 px-8 flex items-center justify-center bg-white text-black border border-black text-sm font-black uppercase tracking-wider hover:bg-black hover:text-white transition-colors cursor-pointer"
                    >
                      BUY PC
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
