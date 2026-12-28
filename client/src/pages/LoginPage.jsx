import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  maskLettersOnlyInput,
  validateFullName,
  validateEmail,
  validatePassword,
} from '../utils/validation.js';

export default function LoginPage({ initialMode = 'login' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, register, continueAsGuest } = useAuth();
  const currentYear = new Date().getFullYear();

  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const rawFrom = location.state?.from;
  const fromPath =
    typeof rawFrom === 'string'
      ? rawFrom
      : rawFrom?.pathname
        ? `${rawFrom.pathname}${rawFrom.search || ''}`
        : '/';
  const redirectNotice = location.state?.message || '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const nextErrors = {};
    if (mode === 'register') {
      const nameErr = validateFullName(name);
      if (nameErr) nextErrors.fullName = nameErr;
    }
    const emailErr = validateEmail(email);
    if (emailErr) nextErrors.email = emailErr;

    const passErr = validatePassword(password);
    if (passErr) nextErrors.password = passErr;

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register(name.trim().toUpperCase(), email.trim(), password);
      }
      if (location.state?.pendingPreBuilt) {
        navigate('/checkout', {
          replace: true,
          state: { applyPreBuilt: location.state.pendingPreBuilt },
        });
      } else {
        navigate(fromPath, { replace: true });
      }
    } catch (err) {
      if (err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      } else {
        setError(err.message || 'Authentication failed.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleContinueAsGuest = () => {
    continueAsGuest();
    navigate('/', { replace: true, state: null });
  };

  const inputClass = (hasErr, extra = '') =>
    `w-full h-11 px-3.5 bg-white border ${hasErr ? 'border-black' : 'border-gray-300 focus:border-black'
    } focus:outline-none text-sm font-medium text-black placeholder:text-gray-400 rounded-none transition-colors [&:-webkit-autofill]:shadow-[inset_0_0_0_1000px_#ffffff] [&:-webkit-autofill]:[-webkit-text-fill-color:#000000] ${extra}`;

  return (
    <div className="min-h-screen bg-white text-black grid grid-rows-[1fr_auto_1fr] justify-items-center px-6 py-8">
      <div aria-hidden="true" />

      {/* CENTERED MONOLITH COLUMN */}
      <main className="w-full max-w-[380px] flex flex-col items-center">
        <span className="text-3xl font-black tracking-tighter text-black select-none text-center mb-10 uppercase">
          PC4U.
        </span>

        <div className="w-full">
          <div className="w-full pb-3 mb-6 border-b border-black flex items-baseline justify-between gap-4">
            <h1 className="text-sm font-black uppercase tracking-normal text-black">
              {mode === 'login' ? 'SIGN IN' : 'CREATE ACCOUNT'}
            </h1>
            <button
              type="button"
              onClick={() => {
                const nextMode = mode === 'login' ? 'register' : 'login';
                setMode(nextMode);
                setError('');
                setFieldErrors({});
                navigate(nextMode === 'login' ? '/login' : '/register', {
                  state: location.state,
                  replace: true,
                });
              }}
              className="text-[11px] font-bold uppercase tracking-normal text-gray-500 hover:text-black transition-colors cursor-pointer"
            >
              {mode === 'login' ? 'CREATE ACCOUNT' : 'SIGN IN'}
            </button>
          </div>

          {redirectNotice && (
            <p className="mb-5 text-xs font-mono text-black">
              ▲ {redirectNotice}
            </p>
          )}

          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-[10px] font-bold uppercase tracking-normal text-gray-500 mb-1.5"
                >
                  FULL NAME
                </label>
                <input
                  id="auth-name"
                  type="text"
                  maxLength={60}
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(e) => {
                    const input = e.target;
                    const cursor = input.selectionStart;
                    const raw = input.value;
                    const { value, warning } = maskLettersOnlyInput(raw);
                    const nextVal = value.toUpperCase();
                    const nextCursor = Math.max(0, (cursor ?? 0) - (raw.length - nextVal.length));
                    setName(nextVal);
                    setFieldErrors((prev) => ({ ...prev, fullName: warning }));
                    requestAnimationFrame(() => {
                      if (document.activeElement === input) {
                        input.setSelectionRange(nextCursor, nextCursor);
                      }
                    });
                  }}
                  onBlur={() => {
                    const err = validateFullName(name);
                    if (err) setFieldErrors((prev) => ({ ...prev, fullName: err }));
                  }}
                  className={inputClass(fieldErrors.fullName, 'uppercase placeholder:normal-case')}
                />
                {fieldErrors.fullName && (
                  <p className="mt-1 text-[11px] font-mono text-black">▲ {fieldErrors.fullName}</p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-[10px] font-bold uppercase tracking-normal text-gray-500 mb-1.5"
              >
                EMAIL ADDRESS
              </label>
              <input
                id="auth-email"
                type="email"
                placeholder="Enter your email address"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
                }}
                onBlur={() => {
                  if (!email.trim()) return;
                  const err = validateEmail(email);
                  if (err) setFieldErrors((prev) => ({ ...prev, email: err }));
                }}
                className={inputClass(fieldErrors.email)}
              />
              {fieldErrors.email && (
                <p className="mt-1 text-[11px] font-mono text-black">▲ {fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-[10px] font-bold uppercase tracking-normal text-gray-500 mb-1.5"
              >
                PASSWORD
              </label>
              <input
                id="auth-password"
                type="password"
                placeholder={mode === 'login' ? 'Enter your password' : 'Minimum 6 characters'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: '' }));
                }}
                onBlur={() => {
                  if (!password) return;
                  const err = validatePassword(password);
                  if (err) setFieldErrors((prev) => ({ ...prev, password: err }));
                }}
                className={inputClass(fieldErrors.password)}
              />
              {fieldErrors.password && (
                <p className="mt-1 text-[11px] font-mono text-black">▲ {fieldErrors.password}</p>
              )}
            </div>

            {error && (
              <p className="text-xs font-mono text-black">
                ▲ {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-11 mt-2 bg-black text-white border border-black text-xs font-black uppercase tracking-normal hover:bg-neutral-800 disabled:opacity-50 transition-colors cursor-pointer rounded-none"
            >
              {isSubmitting
                ? 'PLEASE WAIT...'
                : mode === 'login'
                  ? 'SIGN IN'
                  : 'CREATE ACCOUNT'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-gray-200" />
            <span className="text-[10px] font-mono uppercase text-gray-400">OR</span>
            <div className="h-px flex-1 bg-gray-200" />
          </div>

          <button
            type="button"
            onClick={handleContinueAsGuest}
            className="w-full h-11 bg-white text-gray-700 border border-gray-300 text-xs font-bold uppercase tracking-normal hover:border-black hover:text-black transition-colors cursor-pointer rounded-none"
          >
            CONTINUE WITHOUT SIGNING IN
          </button>
        </div>
      </main>

      {/* CENTERED BOTTOM COPYRIGHT */}
      <footer className="self-end pt-10 text-center text-[10px] font-mono uppercase tracking-normal text-gray-400 select-none">
        © {currentYear} PC4U. — ALL RIGHTS RESERVED.
      </footer>
    </div>
  );
}
