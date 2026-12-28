import { API_URL } from '../utils/api.js';
import { useState, useEffect } from 'react';

function formatCommentDate(dateStr) {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export default function CommentsSection({
  buildId,
  token,
  user,
  onAuthRequired,
  onCountChange,
}) {
  const [comments, setComments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    if (!buildId) return;
    let isMounted = true;
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    fetch(`${API_URL}/api/prebuilts/${buildId}/comments`, { headers })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!isMounted) return;
        const list = Array.isArray(data) ? data : [];
        setComments(list);
        onCountChange?.(list.length);
        setIsLoading(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setComments([]);
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [buildId, token]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user || !token) {
      onAuthRequired?.();
      return;
    }

    const trimmed = text.trim();
    if (!trimmed) {
      setError('Enter a comment before posting.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/api/prebuilts/${buildId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || data?.error || 'Failed to post comment.');
      }

      if (data?.comment) {
        setComments((prev) => {
          const next = [data.comment, ...prev];
          onCountChange?.(typeof data.commentCount === 'number' ? data.commentCount : next.length);
          return next;
        });
      }
      setText('');
    } catch (err) {
      setError(err?.message || 'Failed to post comment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (commentId) => {
    if (!user || !token || deletingId) return;
    setDeletingId(commentId);

    try {
      const res = await fetch(
        `${API_URL}/api/prebuilts/${buildId}/comments/${commentId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setComments((prev) => {
          const next = prev.filter((c) => String(c._id) !== String(commentId));
          onCountChange?.(typeof data.commentCount === 'number' ? data.commentCount : next.length);
          return next;
        });
      }
    } catch {
      // Ignore network errors cleanly
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  return (
    <div>
      <div className="pb-3 mb-4 border-b border-black flex items-baseline justify-between gap-4">
        <h2 className="text-sm font-black uppercase tracking-normal text-black">
          COMMENTS
        </h2>
        <span className="text-xs font-mono tabular-nums text-gray-500">
          {comments.length}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mb-6">
        <textarea
          rows={3}
          maxLength={500}
          disabled={isSubmitting}
          value={text}
          onFocus={(e) => {
            if (!user) {
              e.target.blur();
              onAuthRequired?.();
            }
          }}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError('');
          }}
          placeholder="Write a comment..."
          className="w-full border border-gray-300 focus:border-black bg-white p-3 text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none rounded-none resize-none"
        />

        <div className="mt-2 flex items-center justify-between gap-4">
          <div className="min-w-0">
            {error && (
              <span className="text-xs font-mono text-black">▲ {error}</span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-[11px] font-mono tabular-nums text-gray-400">
              {text.length} / 500
            </span>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-9 px-5 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'POSTING...' : 'POST'}
            </button>
          </div>
        </div>
      </form>

      {isLoading ? (
        <p className="text-xs font-mono uppercase text-gray-400 py-6">
          LOADING COMMENTS...
        </p>
      ) : comments.length === 0 ? (
        <p className="text-xs font-mono uppercase text-gray-400 py-6">
          NO COMMENTS YET.
        </p>
      ) : (
        <div>
          {comments.map((comment) => {
            const cid = String(comment._id);
            const isConfirming = confirmDeleteId === cid;

            return (
              <div
                key={cid}
                className="py-4 border-b border-gray-200 last:border-b-0"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-black uppercase tracking-normal text-black">
                      {comment.authorName}
                    </span>
                    <span className="text-[11px] font-mono text-gray-400">
                      {formatCommentDate(comment.createdAt)}
                    </span>
                  </div>

                  {comment.isOwner && (
                    <div className="flex items-center gap-2 shrink-0">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingId === cid}
                            onClick={() => handleDelete(cid)}
                            className="text-[11px] font-black uppercase tracking-normal text-black underline cursor-pointer disabled:opacity-50"
                          >
                            CONFIRM
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-[11px] font-bold uppercase tracking-normal text-gray-400 hover:text-black cursor-pointer"
                          >
                            CANCEL
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(cid)}
                          className="text-[11px] font-bold uppercase tracking-normal text-gray-400 hover:text-black cursor-pointer"
                        >
                          DELETE
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <p className="mt-1.5 text-sm font-normal text-black leading-relaxed whitespace-pre-wrap break-words">
                  {comment.text}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
