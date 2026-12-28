import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function NotFound() {
  const navigate = useNavigate();
  const { user, isGuest } = useAuth();
  const currentYear = new Date().getFullYear();
  const hasAccess = Boolean(user || isGuest);

  return (
    <div className="min-h-screen bg-white text-black grid grid-rows-[1fr_auto_1fr] justify-items-center px-6 py-8">
      <div aria-hidden="true" />

      <main className="w-full max-w-[380px] flex flex-col items-center">
        <span className="text-3xl font-black tracking-tighter text-black select-none text-center mb-10 uppercase">
          PC4U.
        </span>

        <div className="w-full">
          <div className="w-full pb-3 mb-6 border-b border-black flex items-baseline justify-between gap-4">
            <h1 className="text-sm font-black uppercase tracking-normal text-black">
              404
            </h1>
            <span className="text-[11px] font-mono uppercase text-gray-500">
              PAGE NOT FOUND
            </span>
          </div>

          <p className="text-sm font-medium text-black mb-7">
            The page you&apos;re looking for doesn&apos;t exist or may have been moved.
          </p>

          <button
            type="button"
            onClick={() => navigate(hasAccess ? '/' : '/login', { replace: true })}
            className="w-full h-11 bg-black text-white border border-black text-xs font-black uppercase tracking-normal hover:bg-neutral-800 transition-colors cursor-pointer rounded-none"
          >
            {hasAccess ? 'RETURN TO BUILD SPACE' : 'GO TO SIGN IN'}
          </button>
        </div>
      </main>

      <footer className="self-end pt-10 text-center text-[10px] font-mono uppercase tracking-normal text-gray-400 select-none">
        © {currentYear} PC4U. — ALL RIGHTS RESERVED.
      </footer>
    </div>
  );
}
