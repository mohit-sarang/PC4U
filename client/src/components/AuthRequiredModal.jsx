import { useEffect } from 'react';

export default function AuthRequiredModal({
  isOpen,
  title = 'SIGN IN REQUIRED',
  message,
  onClose,
  onSignIn,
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

  if (!isOpen) return null;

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
        aria-labelledby="auth-required-modal-title"
        className="w-full max-w-[420px] max-h-[90vh] overflow-y-auto bg-white border border-black p-5 sm:p-6 md:p-7"
      >
        <div className="pb-3 mb-4 border-b border-black flex items-center justify-between gap-4">
          <h2
            id="auth-required-modal-title"
            className="text-sm font-black uppercase tracking-normal text-black"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-gray-400 hover:text-black text-xl leading-none font-normal cursor-pointer transition-colors"
          >
            ×
          </button>
        </div>

        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-normal text-black leading-relaxed">
            {message}
          </p>
          <p className="mt-2 text-xs text-gray-500 leading-relaxed">
            Sign in to continue. Your selected components will stay intact.
          </p>
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 bg-white text-gray-600 border border-gray-300 text-xs font-bold uppercase tracking-normal hover:border-black hover:text-black transition-colors cursor-pointer"
          >
            CLOSE
          </button>
          <button
            type="button"
            onClick={onSignIn}
            className="h-10 px-6 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer"
          >
            SIGN IN
          </button>
        </div>
      </div>
    </div>
  );
}
