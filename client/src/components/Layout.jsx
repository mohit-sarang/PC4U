import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { checkBuildCompatibility } from '../utils/compatibility.js';
import { useAuth } from '../context/AuthContext.jsx';
import AuthRequiredModal from './AuthRequiredModal.jsx';

export default function Layout({ children, build, progress, totalPrice, totalWattage, isFilterOpen }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [showReviewAuthModal, setShowReviewAuthModal] = useState(false);
  const { errorCount, warningCount } = useMemo(() => checkBuildCompatibility(build), [build]);
  const isSummary = location.pathname === '/cart' || location.pathname === '/summary' || location.pathname === '/checkout';
  const isCart = isSummary;

  const isBuildSpace =
    location.pathname === '/' ||
    location.pathname.startsWith('/select') ||
    location.pathname.startsWith('/product') ||
    location.pathname.startsWith('/details');
  const isPreBuilts = location.pathname.startsWith('/prebuilts');
  const isReview = location.pathname.startsWith('/review');
  const isProfile = location.pathname.startsWith('/profile') || location.pathname.startsWith('/login');
  const isCartRoute = location.pathname === '/cart' || location.pathname === '/summary';

  const navLinkClass = (isActive) =>
    `relative inline-flex items-center leading-none text-xs font-semibold tracking-wider text-black hover:opacity-50 transition-opacity uppercase whitespace-nowrap cursor-pointer ${
      isActive
        ? "after:content-[''] after:pointer-events-none after:absolute after:left-0 after:right-0 after:-bottom-1.5 after:h-[1px] after:bg-black"
        : ''
    }`;

  const handleProceedToCart = () => {
    navigate('/cart');
  };

  return (
    <div className={`w-full flex flex-col items-center overflow-x-clip relative bg-white text-black print:overflow-visible print:p-0 print:m-0 ${isSummary ? 'min-h-screen' : (isCart || isPreBuilts || isReview || isProfile) ? 'min-h-screen pb-12' : 'min-h-screen pb-32'}`}>

      {/* Header */}
      <header className="w-full px-4 sm:px-8 py-3 sm:py-0 sm:h-16 flex flex-wrap sm:flex-nowrap justify-between items-center gap-y-2.5 border-b border-black sticky top-0 bg-white z-50 print:hidden">
        <div className="order-1 sm:w-1/4 flex justify-start">
          <Link to="/" className="text-xl sm:text-2xl md:text-3xl font-black tracking-tighter text-black hover:opacity-60 transition-opacity uppercase whitespace-nowrap">
            PC4U.
          </Link>
        </div>

        <div className="order-3 sm:order-2 w-full sm:w-2/4 flex justify-center border-t sm:border-t-0 border-gray-200 pt-2.5 pb-0.5 sm:py-0">
          <nav className="flex items-center gap-5 sm:gap-6 md:gap-8">
            <Link to="/" className={navLinkClass(isBuildSpace)}>
              BUILD SPACE
            </Link>
            <Link to="/prebuilts" className={navLinkClass(isPreBuilts)}>
              PRE-BUILTS
            </Link>
            <Link
              to="/review"
              onClick={(e) => {
                if (!user) {
                  e.preventDefault();
                  setShowReviewAuthModal(true);
                }
              }}
              className={navLinkClass(isReview)}
            >
              REVIEW PC
            </Link>
          </nav>
        </div>

        <div className="order-2 sm:order-3 sm:w-1/4 flex justify-end items-center gap-4 sm:gap-5 md:gap-6 whitespace-nowrap">
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className={navLinkClass(isProfile)}
            >
              PROFILE
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/login')}
              className={navLinkClass(false)}
            >
              SIGN IN
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate('/cart')}
            className={navLinkClass(isCartRoute)}
          >
            CART [{Object.values(build || {}).filter(Boolean).length}]
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {children}

      {/* Bottom Bar */}
      {!isFilterOpen && !isCart && !isPreBuilts && !isReview && !isProfile && (
        <div className="fixed bottom-0 left-0 w-full bg-white border-t border-black py-2.5 sm:py-3.5 z-40">
          <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap sm:grid sm:grid-cols-[1fr_auto_1fr] items-center justify-between gap-2 sm:gap-4">
            <div className="justify-self-start">
              <span className="font-sans text-[10px] sm:text-xs font-bold uppercase tracking-wider tabular-nums text-black whitespace-nowrap">
                TOTAL: ₹{totalPrice.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="order-3 sm:order-2 w-full sm:w-auto justify-self-center">
              {progress === 100 ? (
                <button
                  onClick={handleProceedToCart}
                  className="h-10 sm:h-11 w-full sm:w-64 md:w-72 flex items-center justify-center bg-black text-white text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] hover:bg-gray-900 transition-colors cursor-pointer border border-black"
                >
                  PROCEED TO CART
                </button>
              ) : (
                <div className="relative h-10 sm:h-11 w-full sm:w-64 md:w-72 border border-black bg-gray-100 flex items-center justify-center overflow-hidden">
                  {/* The Fill */}
                  <div
                    className="absolute top-0 left-0 h-full bg-black transition-all duration-500 ease-out"
                    style={{ width: `${progress}%` }}
                  />

                  {/* The Blended Text */}
                  <span className="relative z-10 text-white mix-blend-difference text-[11px] sm:text-xs font-light uppercase tracking-[0.2em] pointer-events-none">
                    {progress === 0 ? "SELECT COMPONENTS TO BEGIN" : `PROGRESS ${progress}%`}
                  </span>
                </div>
              )}
            </div>

            <div className="order-2 sm:order-3 justify-self-end flex flex-col lg:flex-row items-end lg:items-center gap-1 lg:gap-3">
              {(errorCount > 0 || warningCount > 0) && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) {
                        setShowReviewAuthModal(true);
                        return;
                      }
                      navigate('/review');
                    }}
                    title="View compatibility details"
                    className="whitespace-nowrap font-sans text-[10px] sm:text-xs font-bold uppercase tracking-wider text-black underline underline-offset-4 decoration-gray-400 hover:decoration-black transition-colors cursor-pointer"
                  >
                    {errorCount > 0
                      ? `▲ ${errorCount} ${errorCount === 1 ? 'ISSUE' : 'ISSUES'}`
                      : `! ${warningCount} WARN`}
                  </button>
                  <span className="hidden lg:inline text-gray-300 select-none">|</span>
                </>
              )}
              <span className="whitespace-nowrap font-sans text-[10px] sm:text-xs font-bold uppercase tracking-wider tabular-nums text-black">
                EST. WATTAGE: {totalWattage} W
              </span>
            </div>
          </div>
        </div>
      )}

      <AuthRequiredModal
        isOpen={showReviewAuthModal}
        message="You can't access Review PC without signing in."
        onClose={() => setShowReviewAuthModal(false)}
        onSignIn={() => {
          setShowReviewAuthModal(false);
          navigate('/login', {
            state: {
              from: { pathname: '/review' },
              message: 'Sign in to review your build.',
            },
          });
        }}
      />
    </div>
  );
}