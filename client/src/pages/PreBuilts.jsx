import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { BUILD_SLOTS } from '../data/constants.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useBuild } from '../context/BuildContext.jsx';
import AuthRequiredModal from '../components/AuthRequiredModal.jsx';
import FractionalStar from '../components/FractionalStar.jsx';
import PartImage from '../components/PartImage.jsx';
import {
  normalizeBuild,
  normalizeComponentsForSavedBuild,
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
  const location = useLocation();
  const { token, user, isAuthenticated } = useAuth();
  const { activeSavedBuildId, setActiveSavedBuildId } = useBuild();
  const [prebuilts, setPrebuilts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showWakeHint, setShowWakeHint] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [budgetFilter, setBudgetFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('NEWEST');
  const [savedByPreBuiltId, setSavedByPreBuiltId] = useState({});
  const [pendingBookmarkIds, setPendingBookmarkIds] = useState(() => new Set());
  const [hoverRatings, setHoverRatings] = useState({});
  const [pendingRatingIds, setPendingRatingIds] = useState(() => new Set());
  const [rateErrors, setRateErrors] = useState({});
  const [authModalAction, setAuthModalAction] = useState(null);
  const [pendingBuyBuild, setPendingBuyBuild] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteErrors, setDeleteErrors] = useState({});

  useEffect(() => {
    if (!isLoading) return;
    const timer = setTimeout(() => setShowWakeHint(true), 3000);
    return () => clearTimeout(timer);
  }, [isLoading]);

  useEffect(() => {
    let isMounted = true;
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    fetch('http://localhost:5000/api/prebuilts', { headers })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!isMounted) return;
        const normalized = Array.isArray(data) ? data.map(normalizeBuild) : [];
        setPrebuilts(normalized);
        setFetchError('');
        setIsLoading(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setPrebuilts([]);
        setFetchError('Could not load builds.');
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [token]);

  useEffect(() => {
    if (!isLoading) return;
    const timer = setTimeout(() => setShowWakeHint(true), 3000);
    return () => clearTimeout(timer);
  }, [isLoading]);

  useEffect(() => {
    if (!isAuthenticated || !token) return;

    let isMounted = true;
    fetch('http://localhost:5000/api/builds/saved', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!isMounted || !Array.isArray(data)) return;
        const nextMap = {};
        for (const item of data) {
          if (item?.sourcePreBuiltId) {
            nextMap[String(item.sourcePreBuiltId)] = String(item._id || item.id);
          }
        }
        setSavedByPreBuiltId(nextMap);
      })
      .catch(() => {
        // Ignore fetch errors silently
      });

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, token]);

  const filteredAndSorted = useMemo(() => {
    const filtered = prebuilts.filter((b) => {
      if (budgetFilter === 'UNDER_75K') return b.totalPrice < 75000;
      if (budgetFilter === '75K_150K') return b.totalPrice >= 75000 && b.totalPrice <= 150000;
      if (budgetFilter === 'OVER_150K') return b.totalPrice > 150000;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'TOP_RATED') return (b.averageRating ?? b.rating ?? 0) - (a.averageRating ?? a.rating ?? 0);
      if (sortBy === 'PRICE_ASC') return a.totalPrice - b.totalPrice;
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });
  }, [prebuilts, budgetFilter, sortBy]);

  const handleRateBuild = async (e, prebuilt, starValue) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      setAuthModalAction('rate');
      return;
    }

    const preBuiltId = String(prebuilt._id || prebuilt.id);
    if (pendingRatingIds.has(preBuiltId)) return;

    setPendingRatingIds((prev) => {
      const next = new Set(prev);
      next.add(preBuiltId);
      return next;
    });
    setRateErrors((prev) => {
      if (!prev[preBuiltId]) return prev;
      const next = { ...prev };
      delete next[preBuiltId];
      return next;
    });

    try {
      const res = await fetch(`http://localhost:5000/api/prebuilts/${preBuiltId}/rate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ value: starValue }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || data?.error || 'Failed to rate.');
      }

      setPrebuilts((prev) =>
        prev.map((item) => {
          if (String(item._id || item.id) !== preBuiltId) return item;
          return {
            ...item,
            averageRating: typeof data.averageRating === 'number' ? data.averageRating : item.averageRating,
            rating: typeof data.averageRating === 'number' ? data.averageRating : item.rating,
            ratingCount: typeof data.ratingCount === 'number' ? data.ratingCount : item.ratingCount,
            userRating: typeof data.userRating === 'number' ? data.userRating : starValue,
          };
        })
      );
    } catch {
      setRateErrors((prev) => ({ ...prev, [preBuiltId]: 'Failed to rate.' }));
    } finally {
      setPendingRatingIds((prev) => {
        const next = new Set(prev);
        next.delete(preBuiltId);
        return next;
      });
    }
  };

  const handleDeletePublishedBuild = async (e, preBuiltId) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user || !token || deletingId) return;
    setDeletingId(preBuiltId);
    setDeleteErrors((prev) => {
      if (!prev[preBuiltId]) return prev;
      const next = { ...prev };
      delete next[preBuiltId];
      return next;
    });

    try {
      const res = await fetch(`http://localhost:5000/api/prebuilts/${preBuiltId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || data?.error || 'Failed to delete build.');
      }

      setPrebuilts((prev) =>
        prev.filter((item) => String(item._id || item.id) !== String(preBuiltId))
      );
    } catch (err) {
      setDeleteErrors((prev) => ({
        ...prev,
        [preBuiltId]: err?.message || 'Failed to delete build.',
      }));
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  const handleCustomize = (e, prebuilt) => {
    e.stopPropagation();
    setBuild(prebuilt.components || {});
    navigate('/');
  };

  const handleToggleSave = async (e, prebuilt) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      setAuthModalAction('save');
      return;
    }

    const preBuiltId = String(prebuilt._id || prebuilt.id);
    if (pendingBookmarkIds.has(preBuiltId)) return;

    setPendingBookmarkIds((prev) => {
      const next = new Set(prev);
      next.add(preBuiltId);
      return next;
    });

    const existingSavedId = savedByPreBuiltId[preBuiltId];

    try {
      if (existingSavedId) {
        const res = await fetch(`http://localhost:5000/api/builds/saved/${existingSavedId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          setSavedByPreBuiltId((prev) => {
            const next = { ...prev };
            delete next[preBuiltId];
            return next;
          });
          if (activeSavedBuildId && String(activeSavedBuildId) === String(existingSavedId)) {
            setActiveSavedBuildId(null);
          }
        }
      } else {
        const res = await fetch('http://localhost:5000/api/builds/saved', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: prebuilt.name,
            components: normalizeComponentsForSavedBuild(prebuilt.components),
            totalPrice: prebuilt.totalPrice,
            estimatedWattage: prebuilt.totalWattage,
            sourcePreBuiltId: preBuiltId,
          }),
        });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          const newId = data?._id || data?.build?._id || data?.savedBuild?._id;
          if (newId) {
            setSavedByPreBuiltId((prev) => ({
              ...prev,
              [preBuiltId]: String(newId),
            }));
          }
        }
      }
    } catch (err) {
      console.error('Failed to toggle saved build:', err);
    } finally {
      setPendingBookmarkIds((prev) => {
        const next = new Set(prev);
        next.delete(preBuiltId);
        return next;
      });
    }
  };

  const handleBuyPC = (e, prebuilt) => {
    e.stopPropagation();
    if (!user) {
      setPendingBuyBuild(prebuilt);
      setAuthModalAction('checkout');
      return;
    }
    const components = prebuilt.components || {};
    setBuild(components);
    navigate('/checkout', { state: { from: 'prebuilts', prebuiltName: prebuilt.name } });
  };

  return (
    <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10 pb-20 bg-white text-black">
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
      <div className="flex flex-col gap-2.5 md:gap-4 md:flex-row md:items-center md:justify-between pb-5 md:pb-6 mb-6 md:mb-8 border-b border-gray-300">
        <div className="grid grid-cols-4 gap-1.5 w-full md:w-auto md:flex md:flex-wrap md:items-center md:gap-2">
          {BUDGET_FILTERS.map((filter) => {
            const isActive = budgetFilter === filter.id;
            return (
              <button
                key={filter.id}
                onClick={() => setBudgetFilter(filter.id)}
                className={`h-9 md:h-auto w-full md:w-auto flex items-center justify-center px-1 md:px-3 md:py-1.5 text-[10px] md:text-xs font-bold uppercase tracking-normal md:tracking-wider whitespace-nowrap border transition-colors cursor-pointer ${isActive
                  ? 'bg-black text-white border-black'
                  : 'bg-white text-black border-gray-300 hover:border-black'
                  }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-1.5 w-full md:w-auto md:flex md:flex-wrap md:items-center md:gap-2">
          {SORT_OPTIONS.map((option) => {
            const isActive = sortBy === option.id;
            return (
              <button
                key={option.id}
                onClick={() => setSortBy(option.id)}
                className={`h-9 md:h-auto w-full md:w-auto flex items-center justify-center px-1 md:px-3 md:py-1.5 text-[10px] md:text-xs font-sans md:font-mono font-bold uppercase tracking-normal md:tracking-wider whitespace-nowrap border transition-colors cursor-pointer ${isActive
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
      {isLoading ? (
        <div className="border border-black p-12 text-center bg-white">
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-gray-500">
            LOADING PRE-BUILTS...
          </p>
          {showWakeHint && (
            <div className="mt-4">
              <p className="text-xs font-mono uppercase tracking-normal text-black">
                WAKING SERVER...
              </p>
              <p className="text-[11px] font-mono text-gray-500 normal-case mt-1">
                First load after idle may take up to a minute.
              </p>
            </div>
          )}
        </div>
      ) : fetchError ? (
        <div className="border border-black p-12 text-center bg-white">
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-black">
            ▲ {fetchError}
          </p>
        </div>
      ) : filteredAndSorted.length === 0 ? (
        <div className="border border-black p-12 text-center bg-white">
          {prebuilts.length === 0 ? (
            <div className="flex flex-col items-center gap-3">
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-gray-500">
                NO PUBLISHED BUILDS YET.
              </p>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="text-xs font-black uppercase tracking-normal text-black underline underline-offset-4 hover:opacity-70 cursor-pointer"
              >
                BUILD ONE IN BUILD SPACE →
              </button>
            </div>
          ) : (
            <p className="font-mono text-xs font-bold uppercase tracking-widest text-gray-500">
              NO PRE-BUILTS MATCH THIS BUDGET FILTER.
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {filteredAndSorted.map((prebuilt) => {
            const preBuiltId = String(prebuilt._id || prebuilt.id);
            const isBookmarked = Boolean(isAuthenticated && token && savedByPreBuiltId[preBuiltId]);
            const isPending = pendingBookmarkIds.has(preBuiltId);
            const isRatingPending = pendingRatingIds.has(preBuiltId);
            const hoverVal = hoverRatings[preBuiltId] || 0;
            const displayRating = hoverVal || Number(prebuilt.averageRating || 0);
            const avgStr = (prebuilt.averageRating ?? 0).toFixed(1);
            const rateError = rateErrors[preBuiltId];

            return (
              <article
                key={prebuilt.id}
                onClick={() => navigate(`/prebuilts/${prebuilt.id}`, { state: { prebuilt } })}
                className="border border-black bg-white cursor-pointer hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-all"
              >
                {/* CARD HEADER */}
                <div className="px-4 sm:px-6 py-4 border-b border-black flex flex-wrap justify-between items-center gap-x-4 gap-y-2">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
                    <h2 className="text-lg font-black uppercase tracking-tight text-black break-words">
                      {prebuilt.name}
                    </h2>
                    <span className="font-mono text-xs font-bold text-gray-500 tracking-wider">
                      by {String(prebuilt.builder).toUpperCase()}
                    </span>
                  </div>

                  <div
                    className="flex flex-wrap items-center gap-x-2 gap-y-1.5 min-w-0"
                    onMouseLeave={() =>
                      setHoverRatings((prev) => ({ ...prev, [preBuiltId]: 0 }))
                    }
                  >
                    <div
                      className="flex items-center gap-0.5"
                      title={
                        prebuilt.userRating
                          ? `Average: ${avgStr} (${prebuilt.ratingCount || 0}) · Your rating: ${prebuilt.userRating}`
                          : `Average: ${avgStr} (${prebuilt.ratingCount || 0})`
                      }
                    >
                      {[1, 2, 3, 4, 5].map((star) => {
                        const fillPercent = Math.max(
                          0,
                          Math.min(100, (displayRating - (star - 1)) * 100)
                        );
                        return (
                          <button
                            key={star}
                            type="button"
                            disabled={isRatingPending}
                            onClick={(e) => handleRateBuild(e, prebuilt, star)}
                            onMouseEnter={() =>
                              setHoverRatings((prev) => ({ ...prev, [preBuiltId]: star }))
                            }
                            aria-label={`Rate ${star} out of 5`}
                            className="p-0.5 flex items-center justify-center cursor-pointer disabled:opacity-50"
                          >
                            <FractionalStar fillPercent={fillPercent} className="w-3.5 h-3.5" />
                          </button>
                        );
                      })}
                    </div>
                    {rateError ? (
                      <span className="font-mono text-[11px] font-bold text-black whitespace-nowrap">
                        ▲ {rateError}
                      </span>
                    ) : (
                      <span className="font-mono text-xs font-bold text-black tabular-nums">
                        {avgStr} ({prebuilt.ratingCount || 0})
                      </span>
                    )}
                  </div>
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
                        <div
                          className={`aspect-square w-full border p-2 mb-2 flex items-center justify-center ${
                            item
                              ? 'border-gray-300 bg-white'
                              : 'border-gray-200 bg-gray-50'
                          }`}
                        >
                          {item ? (
                            <PartImage
                              src={item.imageURL}
                              alt={`${item.brand} ${item.name}`}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <span className="text-[9px] font-mono uppercase text-gray-400 select-none">
                              NONE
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
                            {item?.name || 'NONE'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* CARD ACTION FOOTER */}
                <div className="px-4 sm:px-6 py-4 bg-white flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-baseline gap-4">
                    <span className="text-xl md:text-2xl font-extrabold text-black tabular-nums tracking-tight">
                      ₹{prebuilt.totalPrice.toLocaleString('en-IN')}
                    </span>
                    <span className="text-gray-300">|</span>
                    <span className="font-mono text-xs font-bold text-gray-500 uppercase tracking-wider tabular-nums">
                      EST. {prebuilt.totalWattage} W
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 w-full sm:w-auto">
                    <button
                      onClick={(e) => handleToggleSave(e, prebuilt)}
                      disabled={isPending}
                      title={isBookmarked ? 'Remove from Saved Builds' : 'Save to Profile'}
                      aria-label={isBookmarked ? 'Remove from Saved Builds' : 'Save to Profile'}
                      className={`w-11 h-11 flex items-center justify-center bg-white text-black border border-black hover:bg-black hover:text-white transition-colors cursor-pointer ${
                        isPending ? 'opacity-50' : ''
                      }`}
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill={isBookmarked ? 'currentColor' : 'none'}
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

                    {Boolean(user && prebuilt.isOwner) && (
                      confirmDeleteId === preBuiltId ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingId === preBuiltId}
                            onClick={(e) => handleDeletePublishedBuild(e, preBuiltId)}
                            className="h-11 px-3 bg-white text-black border border-black text-[10px] font-black uppercase tracking-normal whitespace-nowrap hover:bg-black hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {deletingId === preBuiltId ? '...' : 'CONFIRM'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setConfirmDeleteId(null);
                            }}
                            className="h-11 px-3 bg-white text-gray-500 border border-gray-300 text-[10px] font-bold uppercase tracking-normal whitespace-nowrap hover:border-black hover:text-black transition-colors cursor-pointer"
                          >
                            CANCEL
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setConfirmDeleteId(preBuiltId);
                          }}
                          title="Delete build"
                          aria-label="Delete build"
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
                            aria-hidden="true"
                          >
                            <path d="M3 6h18" />
                            <path d="M8 6V4h8v2" />
                            <path d="M19 6v14H5V6" />
                            <line x1="10" y1="11" x2="10" y2="17" />
                            <line x1="14" y1="11" x2="14" y2="17" />
                          </svg>
                        </button>
                      )
                    )}

                    <button
                      onClick={(e) => handleBuyPC(e, prebuilt)}
                      className="flex-1 sm:flex-none h-11 px-6 sm:px-8 flex items-center justify-center bg-white text-black border border-black text-sm font-black uppercase tracking-wider hover:bg-black hover:text-white transition-colors cursor-pointer"
                    >
                      BUY PC
                    </button>
                  </div>
                </div>
                {deleteErrors[preBuiltId] && (
                  <div className="px-4 sm:px-6 pb-3 text-right">
                    <span className="text-[11px] font-mono text-black">
                      ▲ {deleteErrors[preBuiltId]}
                    </span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      <AuthRequiredModal
        isOpen={Boolean(authModalAction)}
        message={
          authModalAction === 'checkout'
            ? "You can't buy a PC without signing in."
            : authModalAction === 'rate'
              ? "You can't rate a build without signing in."
              : authModalAction === 'comment'
                ? "You can't comment on a build without signing in."
                : "You can't save a build without signing in."
        }
        onClose={() => {
          setAuthModalAction(null);
          setPendingBuyBuild(null);
        }}
        onSignIn={() => {
          const action = authModalAction;
          const targetBuild = pendingBuyBuild;
          setAuthModalAction(null);
          setPendingBuyBuild(null);
          if (action === 'checkout') {
            navigate('/login', {
              state: {
                from: { pathname: '/checkout' },
                pendingPreBuilt: targetBuild,
                message: 'Sign in to complete your order.',
              },
            });
          } else if (action === 'rate') {
            navigate('/login', {
              state: {
                from: location,
                message: 'Sign in to rate builds.',
              },
            });
          } else if (action === 'comment') {
            navigate('/login', {
              state: {
                from: location,
                message: 'Sign in to comment on builds.',
              },
            });
          } else {
            navigate('/login', {
              state: {
                from: location,
                message: 'Sign in to save builds to your profile.',
              },
            });
          }
        }}
      />
    </main>
  );
}
