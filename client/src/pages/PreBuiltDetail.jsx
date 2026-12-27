import { useState, useEffect, useMemo } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { BUILD_SLOTS } from '../data/constants.jsx';
import {
  SEED_PREBUILTS,
  normalizeBuild,
  readSavedBuilds,
  toggleSavedBuildInStorage,
} from '../data/prebuilts.js';

const STARTER_COMMENTS = {
  'seed-mono-entry': [
    {
      id: 'c-entry-1',
      author: 'ROHAN',
      text: 'Clean 1080p starter rig. The DDR4 B760 board keeps total cost super reasonable without cutting corners on Wi-Fi or VRM.',
      createdAt: '2026-12-16T11:20:00Z',
    },
    {
      id: 'c-entry-2',
      author: 'KABIR',
      text: 'Ran this exact CPU + RX 7600 combo in a 4000D Airflow—whisper quiet under load.',
      createdAt: '2026-12-19T16:45:00Z',
    },
  ],
  'seed-kinetic-sff': [
    {
      id: 'c-kinetic-1',
      author: 'DEV',
      text: '7800 XT + 7600X is the sweet spot for 1440p raster performance right now. Love the North Charcoal pairing.',
      createdAt: '2026-12-19T08:15:00Z',
    },
  ],
  'seed-monolith-1440p': [
    {
      id: 'c-mono-1',
      author: 'ANANYA',
      text: '7800X3D with the AK620 Zero Dark is dead silent and hits insane 1% lows in competitive titles.',
      createdAt: '2026-12-21T14:10:00Z',
    },
    {
      id: 'c-mono-2',
      author: 'SIDDHARTH',
      text: 'Swapped in a 2TB SN850X and haven’t looked back. Solid cable routing in the 4000D.',
      createdAt: '2026-12-23T19:05:00Z',
    },
  ],
  'seed-studio-core-x': [
    {
      id: 'c-studio-1',
      author: 'MEERA',
      text: '64GB Dominator Titanium + 14900K chews through 4K DaVinci Resolve timelines effortlessly.',
      createdAt: '2026-12-23T10:30:00Z',
    },
  ],
};

function readUserRating(buildId) {
  try {
    const raw = localStorage.getItem(`pc4u_prebuilt_ratings_${buildId}`);
    const val = raw ? Number(raw) : 0;
    return val >= 1 && val <= 5 ? val : 0;
  } catch {
    return 0;
  }
}

function readComments(buildId) {
  try {
    const raw = localStorage.getItem(`pc4u_prebuilt_comments_${buildId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore parse errors and fall back to starter comments
  }
  return STARTER_COMMENTS[buildId] || [];
}

function formatCommentDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'RECENT';
  return date.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).toUpperCase();
}

const UNIFORM_BTN =
  'bg-white text-black border border-black px-5 py-2.5 text-xs font-bold uppercase tracking-widest hover:bg-black hover:text-white transition-colors cursor-pointer';

export default function PreBuiltDetail({ setBuild }) {
  const { id } = useParams();
  return <PreBuiltDetailContent key={id} id={id} setBuild={setBuild} />;
}

function PreBuiltDetailContent({ id, setBuild }) {
  const location = useLocation();
  const navigate = useNavigate();

  const localPrebuilt = useMemo(() => {
    if (location.state?.prebuilt) {
      return normalizeBuild(location.state.prebuilt, 0);
    }
    return SEED_PREBUILTS.find((b) => b.id === id) || null;
  }, [id, location.state]);

  const [fetchedPrebuilt, setFetchedPrebuilt] = useState(null);
  const [fetchDone, setFetchDone] = useState(Boolean(localPrebuilt));
  const [savedBuilds, setSavedBuilds] = useState(() => readSavedBuilds());
  const [copied, setCopied] = useState(false);

  const [userRating, setUserRating] = useState(() => readUserRating(id));
  const [hoverRating, setHoverRating] = useState(0);

  const [comments, setComments] = useState(() => readComments(id));
  const [commentText, setCommentText] = useState('');

  useEffect(() => {
    if (localPrebuilt) return;

    let isMounted = true;

    fetch(`http://localhost:5000/api/prebuilts/${id}`)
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
  }, [id, localPrebuilt]);

  const prebuilt = localPrebuilt || fetchedPrebuilt;
  const isLoading = !prebuilt && !fetchDone;

  const isSaved = useMemo(
    () => Boolean(prebuilt && savedBuilds.some((b) => String(b.id || b._id) === prebuilt.id)),
    [prebuilt, savedBuilds]
  );

  const { avgRating, ratingCount } = useMemo(() => {
    if (!prebuilt) return { avgRating: '0.0', ratingCount: 0 };
    const baseRating = prebuilt.rating || 4.5;
    const baseCount = prebuilt.ratingCount || 12;
    if (!userRating) {
      return { avgRating: baseRating.toFixed(1), ratingCount: baseCount };
    }
    const totalCount = baseCount + 1;
    const updatedAvg = (baseRating * baseCount + userRating) / totalCount;
    return { avgRating: updatedAvg.toFixed(1), ratingCount: totalCount };
  }, [prebuilt, userRating]);

  const handleBuyPC = () => {
    if (!prebuilt) return;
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

  const handleToggleSave = () => {
    if (!prebuilt) return;
    setSavedBuilds(toggleSavedBuildInStorage(prebuilt));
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

  const handleCustomize = () => {
    if (!prebuilt) return;
    setBuild(prebuilt.components || {});
    navigate('/');
  };

  const handleRate = (star) => {
    setUserRating(star);
    try {
      localStorage.setItem(`pc4u_prebuilt_ratings_${id}`, String(star));
    } catch (err) {
      console.error('Failed to save rating', err);
    }
  };

  const handlePostComment = (e) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;

    const newComment = {
      id: `comment-${Date.now()}`,
      author: 'MOHIT',
      isOwn: true,
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextComments = [newComment, ...comments];
    setComments(nextComments);
    setCommentText('');

    try {
      localStorage.setItem(`pc4u_prebuilt_comments_${id}`, JSON.stringify(nextComments));
    } catch (err) {
      console.error('Failed to save comment', err);
    }
  };

  const handleDeleteComment = (commentId) => {
    const updatedComments = comments.filter((c) => c.id !== commentId);
    setComments(updatedComments);
    try {
      localStorage.setItem(`pc4u_prebuilt_comments_${id}`, JSON.stringify(updatedComments));
    } catch (err) {
      console.error('Failed to delete comment', err);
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

  const activeStar = hoverRating || userRating;

  return (
    <main className="w-full max-w-5xl mx-auto px-6 pt-8 pb-16 bg-white text-black print:max-w-none print:p-0">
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
          <div className="flex items-center gap-3 font-mono text-xs font-bold tracking-wider">
            <span className="text-gray-500">
              by {String(prebuilt.builder).toUpperCase()}
            </span>
            <span className="text-black tabular-nums">
              ★ {avgRating} ({ratingCount} RATINGS)
            </span>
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
            title={isSaved ? 'Saved to Builds' : 'Save Build'}
            aria-label="Save Build"
            className="w-11 h-11 flex items-center justify-center bg-white text-black hover:bg-black hover:text-white transition-colors cursor-pointer"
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
      <section className="border border-black bg-white mt-6">
        <div className="px-6 py-3 border-b border-black flex justify-between items-center bg-white">
          <span className="text-xs font-bold uppercase tracking-widest text-black">
            COMPONENT SPECIFICATION
          </span>
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-gray-500">
            PRICE (INR)
          </span>
        </div>

        <div className="divide-y divide-black">
          {BUILD_SLOTS.map((slot) => {
            const item = prebuilt.components?.[slot.id];
            const slotLabel = slot.id === 'ram' ? 'RAM' : slot.name;

            return (
              <div
                key={slot.id}
                className="px-6 py-4 flex items-center justify-between gap-4 bg-white"
              >
                <div className="flex items-center gap-5 min-w-0">
                  <div className="w-16 h-16 border border-gray-300 p-1.5 flex items-center justify-center bg-white shrink-0">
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
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      {slotLabel}
                    </span>
                    <span className="text-sm md:text-base font-black text-black uppercase break-words">
                      {item ? `${item.brand} ${item.name}` : 'UNASSIGNED'}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <span className="font-mono text-sm md:text-base font-bold text-black tabular-nums">
                    {item ? `₹${item.price.toLocaleString('en-IN')}` : '—'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 border-t-2 border-black flex flex-wrap justify-between items-center gap-4 bg-white">
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-gray-500 tabular-nums">
            EST. WATTAGE: {prebuilt.totalWattage} W
          </span>
          <span className="text-lg font-black uppercase tracking-tight text-black tabular-nums">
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
              {userRating ? `YOUR RATING: ${userRating}/5` : 'SELECT 1 TO 5 STARS'}
            </p>
          </div>

          <div
            className="flex items-center gap-2"
            onMouseLeave={() => setHoverRating(0)}
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const filled = star <= activeStar;
              return (
                <button
                  key={star}
                  type="button"
                  onClick={() => handleRate(star)}
                  onMouseEnter={() => setHoverRating(star)}
                  aria-label={`Rate ${star} out of 5`}
                  className="text-2xl leading-none text-black bg-white border border-black w-10 h-10 flex items-center justify-center hover:bg-black hover:text-white transition-colors cursor-pointer"
                >
                  {filled ? '★' : '☆'}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* COMMENTS FEED */}
      <section className="border border-black p-6 mt-6 bg-white print:hidden">
        <h2 className="text-xs font-bold uppercase tracking-widest border-b border-black pb-3 mb-4 text-black tabular-nums">
          COMMENTS [{comments.length}]
        </h2>

        <form onSubmit={handlePostComment} className="mb-6">
          <textarea
            rows={3}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="SHARE YOUR THOUGHTS ON THIS BUILD..."
            className="border border-black p-3 w-full text-sm text-black placeholder:text-gray-400 placeholder:font-mono placeholder:text-xs focus:outline-none bg-white resize-y"
          />
          <div className="mt-3 flex justify-end">
            <button type="submit" className={UNIFORM_BTN}>
              POST COMMENT
            </button>
          </div>
        </form>

        {comments.length === 0 ? (
          <p className="font-mono text-xs text-gray-500 uppercase py-4">
            NO COMMENTS YET. BE THE FIRST TO COMMENT.
          </p>
        ) : (
          <div>
            {comments.map((comment) => {
              const isOwnComment =
                comment.isOwn === true || comment.author?.toUpperCase() === 'MOHIT';

              return (
                <div
                  key={comment.id}
                  className="border-b border-dotted border-gray-300 py-4 last:border-b-0"
                >
                  <div className="flex justify-between items-center gap-4 mb-1.5">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-black uppercase tracking-wider text-black">
                        {String(comment.author).toUpperCase()}
                      </span>
                      <span className="font-mono text-[11px] text-gray-500 uppercase">
                        {formatCommentDate(comment.createdAt)}
                      </span>
                    </div>

                    {isOwnComment && (
                      <button
                        type="button"
                        onClick={() => handleDeleteComment(comment.id)}
                        title="Delete comment"
                        aria-label="Delete comment"
                        className="text-gray-400 hover:text-black transition-colors cursor-pointer p-1"
                      >
                        <svg
                          width="16"
                          height="16"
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
                    )}
                  </div>
                  <p className="text-sm text-black leading-relaxed">
                    {comment.text}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
