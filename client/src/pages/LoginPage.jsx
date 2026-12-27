import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, register, demoLogin } = useAuth();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const redirectTo = location.state?.from || '/profile';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemo = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      await demoLogin();
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Demo sign in failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="w-full max-w-md mx-auto px-6 pt-16 pb-20 bg-white text-black">
      <div className="border border-black bg-white">
        <div className="px-6 py-4 border-b border-black flex items-center justify-between">
          <h1 className="text-sm md:text-base font-black uppercase tracking-normal text-black">
            {mode === 'login' ? 'SIGN IN' : 'CREATE ACCOUNT'}
          </h1>
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
            }}
            className="text-xs font-bold uppercase tracking-normal text-gray-500 hover:text-black underline cursor-pointer"
          >
            {mode === 'login' ? 'Create account' : 'Sign in'}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-[11px] font-bold uppercase tracking-normal text-gray-500 mb-1.5">
                FULL NAME
              </label>
              <input
                id="auth-name"
                type="text"
                required
                placeholder="Mohit Sarang"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 px-3.5 border border-gray-300 focus:border-black bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-[11px] font-bold uppercase tracking-normal text-gray-500 mb-1.5">
              EMAIL ADDRESS
            </label>
            <input
              id="auth-email"
              type="email"
              required
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-11 px-3.5 border border-gray-300 focus:border-black bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-[11px] font-bold uppercase tracking-normal text-gray-500 mb-1.5">
              PASSWORD
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-11 px-3.5 border border-gray-300 focus:border-black bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none"
            />
          </div>

          {error && (
            <p className="text-xs font-mono text-black">
              ▲ {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-11 bg-black text-white border border-black text-xs font-black uppercase tracking-normal hover:bg-gray-900 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSubmitting
              ? 'PLEASE WAIT...'
              : mode === 'login'
                ? 'SIGN IN'
                : 'CREATE ACCOUNT'}
          </button>

          <div className="pt-3 border-t border-gray-200">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleDemo}
              className="w-full h-11 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              CONTINUE AS DEMO USER (MOHIT)
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
