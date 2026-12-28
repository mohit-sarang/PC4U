import { useState, useEffect, useMemo } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { BUILD_SLOTS } from '../data/constants.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useBuild } from '../context/BuildContext.jsx';
import AuthRequiredModal from '../components/AuthRequiredModal.jsx';
import CommentsSection from '../components/CommentsSection.jsx';
import FractionalStar from '../components/FractionalStar.jsx';
import PartImage from '../components/PartImage.jsx';
import {
  normalizeBuild,
  normalizeComponentsForSavedBuild,
} from '../data/prebuilts.js';

export default function PreBuiltDetail({ setBuild }) {
  const { id } = useParams();
  return <PreBuiltDetailContent key={id} id={id} setBuild={setBuild} />;
}

function PreBuiltDetailContent({ id, setBuild }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { token, user, isAuthenticated } = useAuth();
  const { activeSavedBuildId, setActiveSavedBuildId } = useBuild();

  const localPrebuilt = useMemo(() => {
    if (location.state?.prebuilt) {
      return normalizeBuild(location.state.prebuilt, 0);
    }
    return null;
  }, [location.state]);

  const [fetchedPrebuilt, setFetchedPrebuilt] = useState(null);
  const [fetchDone, setFetchDone] = useState(Boolean(localPrebuilt));
  const [savedByPreBuiltId, setSavedByPreBuiltId] = useState({});
  const [isBookmarkPending, setIsBookmarkPending] = useState(false);
  const [isRatingPending, setIsRatingPending] = useState(false);
  const [rateError, setRateError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [authModalAction, setAuthModalAction] = useState(null);
  const [pendingBuyBuild, setPendingBuyBuild] = useState(null);
  const [copied, setCopied] = useState(false);

  const [hoverRating, setHoverRating] = useState(0);

  useEffect(() => {
    let isMounted = true;
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    fetch(`http://localhost:5000/api/prebuilts/${id}`, { headers })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!isMounted) return;
        if (data && (data.id || data._id)) {
          setFetchedPrebuilt(normalizeBuild(data, 0));
        }
        setFetchDone(true);
      })
      .catch(() => {
        if (!isMounted) return;
        setFetchDone(true);
      });

    return () => {
      isMounted = false;
    };
  }, [id, token]);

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

  const prebuilt = fetchedPrebuilt || localPrebuilt;
  const isLoading = !prebuilt && !fetchDone;

  const preBuiltId = prebuilt ? String(prebuilt._id || prebuilt.id) : '';
  const isBookmarked = Boolean(isAuthenticated && token && preBuiltId && savedByPreBuiltId[preBuiltId]);

  const userRating = prebuilt?.userRating || 0;
  const avgRating = (prebuilt?.averageRating ?? prebuilt?.rating ?? 0).toFixed(1);
  const ratingCount = prebuilt?.ratingCount || 0;

  const handleBuyPC = () => {
    if (!prebuilt) return;
    if (!user) {
      setPendingBuyBuild(prebuilt);
      setAuthModalAction('checkout');
      return;
    }
    const components = prebuilt.components || {};
    setBuild(components);
    navigate('/checkout', { state: { from: 'prebuilts', prebuiltName: prebuilt.name } });
  };

  const handleToggleSave = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!prebuilt) return;

    if (!user) {
      setAuthModalAction('save');
      return;
    }

    if (isBookmarkPending) return;
    setIsBookmarkPending(true);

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
      setIsBookmarkPending(false);
    }
  };

  const handleSavePDF = () => {
    window.print();
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    let didShare = false;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        didShare = true;
      } catch {
        didShare = false;
      }
    }

    if (!didShare && navigator.share) {
      try {
        await navigator.share({
          title: prebuilt ? `PC4U — ${prebuilt.name}` : 'PC4U Pre-Built',
          url: shareUrl,
        });
        didShare = true;
      } catch {
        didShare = false;
      }
    }

    if (didShare) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDeletePublishedBuild = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user || !token || isDeleting || !preBuiltId) return;

    setIsDeleting(true);
    setDeleteError('');

    try {
      const res = await fetch(`http://localhost:5000/api/prebuilts/${preBuiltId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || data?.error || 'Failed to delete build.');
      }
      navigate('/prebuilts', { replace: true });
    } catch (err) {
      setDeleteError(err?.message || 'Failed to delete build.');
      setIsDeleting(false);
      setConfirmDelete(false);
    }
  };

  const handleCustomize = () => {
    if (!prebuilt) return;
    setBuild(prebuilt.components || {});
    navigate('/');
  };

  const handleRate = async (star) => {
    if (!user) {
      setAuthModalAction('rate');
      return;
    }
    if (!prebuilt || isRatingPending) return;

    setIsRatingPending(true);
    setRateError('');
    try {
      const res = await fetch(`http://localhost:5000/api/prebuilts/${preBuiltId}/rate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ value: star }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || data?.error || 'Failed to rate.');
      }

      setFetchedPrebuilt((prev) => {
        const base = prev || prebuilt;
        return {
          ...base,
          averageRating: typeof data.averageRating === 'number' ? data.averageRating : base.averageRating,
          rating: typeof data.averageRating === 'number' ? data.averageRating : base.rating,
          ratingCount: typeof data.ratingCount === 'number' ? data.ratingCount : base.ratingCount,
          userRating: typeof data.userRating === 'number' ? data.userRating : star,
        };
      });
    } catch {
      setRateError('Failed to rate.');
    } finally {
      setIsRatingPending(false);
    }
  };

  if (isLoading) {
    return (
      <main className="w-full max-w-5xl mx-auto px-6 pt-8 pb-16 bg-white text-black">
        <div className="border border-black p-12 text-center font-mono text-xs font-bold uppercase tracking-widest text-gray-500">
          LOADING BUILD SPECIFICATION...
        </div>
      </main>
    );
  }

  if (!prebuilt) {
    return (
      <main className="w-full max-w-5xl mx-auto px-6 pt-8 pb-16 bg-white text-black">
        <button
          onClick={() => navigate('/prebuilts')}
          className="group inline-flex items-center gap-2 border border-black bg-white text-black px-4 py-2 text-xs font-bold uppercase tracking-widest hover:bg-black hover:text-white transition-colors mb-6 cursor-pointer"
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
          <span>BACK TO PRE-BUILTS</span>
        </button>
        <div className="border border-black p-12 text-center">
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-gray-500">
            PRE-BUILT CONFIGURATION NOT FOUND.
          </p>
        </div>
      </main>
    );
  }

  const displayRating = hoverRating || Number(prebuilt.averageRating || 0);

  return (
    <main className="w-full max-w-5xl mx-auto px-6 pt-8 pb-16 bg-white text-black print:max-w-none print:p-0 print:bg-white print:text-black">
      {/* TOP BACK NAVIGATION */}
      <button
        onClick={() => navigate('/prebuilts')}
        className="group inline-flex items-center gap-2 border border-black bg-white text-black px-4 py-2 text-xs font-bold uppercase tracking-widest hover:bg-black hover:text-white transition-colors mb-6 cursor-pointer print:hidden"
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
        <span>BACK TO PRE-BUILTS</span>
      </button>

      {/* HEADER BLOCK */}
      <header className="flex flex-wrap justify-between items-end gap-4 pb-5 border-b border-black">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-3xl md:text-4xl font-black uppercase tracking-tight leading-none text-black">
            {prebuilt.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-xs font-bold tracking-wider min-w-0">
            <span className="text-gray-500">
              by {String(prebuilt.builder).toUpperCase()}
            </span>
            <span className="text-black tabular-nums">
              ★ {avgRating} ({ratingCount} RATINGS)
            </span>
            {Boolean(user && prebuilt.isOwner) && (
              <span className="inline-flex items-center gap-2">
                {confirmDelete ? (
                  <>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={handleDeletePublishedBuild}
                      className="text-[10px] font-black uppercase tracking-normal text-black underline whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      {isDeleting ? 'DELETING...' : 'CONFIRM'}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setConfirmDelete(false);
                      }}
                      className="text-[10px] font-bold uppercase tracking-normal text-gray-400 hover:text-black whitespace-nowrap cursor-pointer"
                    >
                      CANCEL
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setConfirmDelete(true);
                    }}
                    className="text-[10px] font-bold uppercase tracking-normal text-gray-400 hover:text-black whitespace-nowrap cursor-pointer"
                  >
                    DELETE
                  </button>
                )}
                {deleteError && (
                  <span className="text-[10px] font-mono text-black">▲ {deleteError}</span>
                )}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5 text-right">
          <span className="text-3xl md:text-4xl font-black leading-none tabular-nums tracking-tight text-black">
            ₹{prebuilt.totalPrice.toLocaleString('en-IN')}
          </span>
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-gray-500 tabular-nums">
            EST. WATTAGE: {prebuilt.totalWattage} W
          </span>
        </div>
      </header>

      {/* ACTION BAR: CONNECTED 4-ICON STRIP + BUY PC */}
      <div className="flex justify-between items-center gap-4 my-6 print:hidden">
        <div className="inline-flex border border-black divide-x divide-black bg-white">
          <button
            onClick={handleToggleSave}
            disabled={isBookmarkPending}
            title={isBookmarked ? 'Remove from Saved Builds' : 'Save to Profile'}
            aria-label={isBookmarked ? 'Remove from Saved Builds' : 'Save to Profile'}
            className={`w-11 h-11 flex items-center justify-center bg-white text-black hover:bg-black hover:text-white transition-colors cursor-pointer ${
              isBookmarkPending ? 'opacity-50' : ''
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
              aria-hidden="true"
            >
              <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
          </button>

          <button
            onClick={handleCustomize}
            title="Customize in Build Space"
            aria-label="Customize in Build Space"
            className="w-11 h-11 flex items-center justify-center bg-white text-black hover:bg-black hover:text-white transition-colors cursor-pointer"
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
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
          </button>

          <button
            onClick={handleSavePDF}
            title="Save as PDF"
            aria-label="Save as PDF"
            className="w-11 h-11 flex items-center justify-center bg-white text-black hover:bg-black hover:text-white transition-colors cursor-pointer"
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
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          </button>

          <button
            onClick={handleShare}
            title={copied ? 'Link Copied!' : 'Share Build'}
            aria-label="Share Build"
            className="w-11 h-11 flex items-center justify-center bg-white text-black hover:bg-black hover:text-white transition-colors cursor-pointer"
          >
            {copied ? (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
                strokeLinejoin="miter"
                aria-hidden="true"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
            ) : (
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
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
            )}
          </button>
        </div>

        <button
          onClick={handleBuyPC}
          className="h-11 px-10 flex items-center justify-center bg-white text-black border border-black text-sm font-black uppercase tracking-wider hover:bg-black hover:text-white transition-colors cursor-pointer"
        >
          BUY PC
        </button>
      </div>

      {/* FULL 8-COMPONENT SPEC BREAKDOWN (PRINT-SAFE) */}
      <section className="border border-black bg-white mt-6 print:border-black print:bg-white">
        <div className="px-6 py-3 border-b border-black flex justify-between items-center bg-white print:border-black print:bg-white">
          <span className="text-xs font-bold uppercase tracking-widest text-black print:text-black">
            COMPONENT SPECIFICATION
          </span>
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-gray-500">
            PRICE (INR)
          </span>
        </div>

        <div className="divide-y divide-black print:divide-black">
          {BUILD_SLOTS.map((slot) => {
            const item = prebuilt.components?.[slot.id];
            const slotLabel = slot.id === 'ram' ? 'RAM' : slot.name;

            return (
              <div
                key={slot.id}
                className="px-6 py-4 flex items-center justify-between gap-4 bg-white print:bg-white"
              >
                <div className="flex items-center gap-5 min-w-0">
                  <div className="w-16 h-16 border border-gray-300 p-1.5 flex items-center justify-center bg-white shrink-0">
                    <PartImage
                      src={item?.imageURL}
                      alt={item ? `${item.brand} ${item.name}` : slotLabel}
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="flex flex-col min-w-0">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {slotLabel}
                    </span>
                    <span className="text-sm md:text-base font-black text-black uppercase break-words print:text-black">
                      {item ? `${item.brand} ${item.name}` : 'UNASSIGNED'}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <span className="font-mono text-sm md:text-base font-bold text-black tabular-nums print:text-black">
                    {item ? `₹${item.price.toLocaleString('en-IN')}` : '—'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 border-t-2 border-black flex flex-wrap justify-between items-center gap-4 bg-white print:border-black print:bg-white">
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-gray-500 tabular-nums">
            EST. WATTAGE: {prebuilt.totalWattage} W
          </span>
          <span className="text-lg font-black uppercase tracking-tight text-black tabular-nums print:text-black">
            TOTAL: ₹{prebuilt.totalPrice.toLocaleString('en-IN')}
          </span>
        </div>
      </section>

      {/* RATE THIS BUILD BOX */}
      <section className="border border-black p-6 mt-8 bg-white print:hidden">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-sm md:text-base font-black uppercase tracking-[0.1em] text-black font-sans">
              RATE THIS BUILD
            </h2>
            <p className="font-mono text-xs text-gray-500 uppercase">
              {rateError
                ? `▲ ${rateError}`
                : userRating
                  ? `YOUR RATING: ${userRating}/5`
                  : 'SELECT 1 TO 5 STARS'}
            </p>
          </div>

          <div
            className="flex items-center gap-2"
            onMouseLeave={() => setHoverRating(0)}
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
                  onClick={() => handleRate(star)}
                  onMouseEnter={() => setHoverRating(star)}
                  aria-label={`Rate ${star} out of 5`}
                  className="bg-white border border-black w-10 h-10 flex items-center justify-center hover:border-black transition-colors cursor-pointer disabled:opacity-50"
                >
                  <FractionalStar fillPercent={fillPercent} className="w-5 h-5" />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* COMMENTS FEED */}
      <section className="border border-black p-6 mt-6 bg-white print:hidden">
        <CommentsSection
          buildId={preBuiltId}
          token={token}
          user={user}
          onAuthRequired={() => setAuthModalAction('comment')}
        />
      </section>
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
