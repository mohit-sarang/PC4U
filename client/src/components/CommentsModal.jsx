import { useEffect } from 'react';
import CommentsSection from './CommentsSection.jsx';

export default function CommentsModal({
  isOpen,
  build,
  token,
  user,
  onClose,
  onAuthRequired,
  onCountChange,
}) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !build) return null;

  const buildId = String(build._id || build.id);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose?.();
        }
      }}
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-[520px] max-h-[90vh] bg-white border border-black flex flex-col"
      >
        <div className="px-6 py-4 border-b border-black flex items-center justify-between gap-4 shrink-0">
          <span className="text-sm font-black uppercase tracking-normal text-black truncate">
            {build.name}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-gray-400 hover:text-black text-xl leading-none font-normal cursor-pointer transition-colors shrink-0"
          >
            ×
          </button>
        </div>

        <div className="p-6 overflow-y-auto">
          <CommentsSection
            buildId={buildId}
            token={token}
            user={user}
            onAuthRequired={onAuthRequired}
            onCountChange={(count) => onCountChange?.(buildId, count)}
          />
        </div>
      </div>
    </div>
  );
}
