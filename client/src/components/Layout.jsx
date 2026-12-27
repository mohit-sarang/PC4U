import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { checkBuildCompatibility } from '../utils/compatibility.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function Layout({ children, build, progress, totalPrice, totalWattage, isFilterOpen }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const { errorCount, warningCount } = useMemo(() => checkBuildCompatibility(build), [build]);
  const isSummary = location.pathname === '/cart' || location.pathname === '/summary' || location.pathname === '/checkout';
  const isCart = isSummary;

  const isBuildSpace = location.pathname === '/' || location.pathname.startsWith('/product') || location.pathname.startsWith('/details');
  const isPreBuilts = location.pathname.startsWith('/prebuilts');
  const isReview = location.pathname.startsWith('/review');
  const isProfile = location.pathname.startsWith('/profile') || location.pathname.startsWith('/login');

  const navLinkClass = (isActive) =>
    `pb-1 text-xs font-semibold tracking-wider text-black hover:opacity-50 transition-opacity uppercase border-b ${isActive ? 'border-black' : 'border-transparent'
    }`;

  const handleProceedToCart = () => {
    const selectedItems = Object.values(build).filter(item => item !== null && item !== undefined);
    try {
      localStorage.setItem('pc4u_cart', JSON.stringify(selectedItems));
      localStorage.setItem('pc4u_build', JSON.stringify(build));
    } catch (e) {
      console.error("Failed to save build to localStorage", e);
    }
    navigate('/cart');
  };

  return (
    <div className={`w-full flex flex-col items-center overflow-x-clip relative bg-white text-black print:overflow-visible print:p-0 print:m-0 ${isSummary ? 'min-h-screen' : (isCart || isPreBuilts || isReview || isProfile) ? 'min-h-screen pb-12' : 'min-h-screen pb-32'}`}>

      {/* Header */}
      <header className="w-full h-16 px-8 flex justify-between items-center border-b border-black sticky top-0 bg-white z-50 print:hidden">
        <div className="w-1/4 flex justify-start">
          <Link to="/" className="text-2xl md:text-3xl font-black tracking-tighter hover:opacity-60 transition-opacity uppercase">
            PC4U.
          </Link>
        </div>

        <div className="w-2/4 flex justify-center">
          <nav className="flex items-center gap-6 md:gap-8">
            <Link to="/" className={navLinkClass(isBuildSpace)}>
              BUILD SPACE
            </Link>
            <Link to="/prebuilts" className={navLinkClass(isPreBuilts)}>
              PRE-BUILTS
            </Link>
            <Link to="/review" className={navLinkClass(isReview)}>
              REVIEW PC
            </Link>
          </nav>
        </div>

        <div className="w-1/4 flex justify-end items-center gap-6 md:gap-8">
          <div
            className="relative py-2"
            onMouseEnter={() => setIsProfileOpen(true)}
            onMouseLeave={() => setIsProfileOpen(false)}
          >
            <button
              type="button"
              onClick={() => setIsProfileOpen((prev) => !prev)}
              className="text-xs font-semibold tracking-wider text-black hover:opacity-50 transition-opacity uppercase h-full cursor-pointer"
            >
              PROFILE
            </button>

            {/* Profile Dropdown */}
            {isProfileOpen && (
              <div className="absolute right-0 top-full w-48 bg-white border border-black shadow-none divide-y divide-gray-200 flex flex-col z-50">
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileOpen(false);
                    navigate('/profile?tab=settings');
                  }}
                  className="p-3 text-xs font-bold tracking-normal text-black hover:bg-gray-50 uppercase text-left transition-colors cursor-pointer"
                >
                  ACCOUNT SETTINGS
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileOpen(false);
                    navigate('/profile?tab=builds');
                  }}
                  className="p-3 text-xs font-bold tracking-normal text-black hover:bg-gray-50 uppercase text-left transition-colors cursor-pointer"
                >
                  SAVED BUILDS
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileOpen(false);
                    navigate('/profile?tab=orders');
                  }}
                  className="p-3 text-xs font-bold tracking-normal text-black hover:bg-gray-50 uppercase text-left transition-colors cursor-pointer"
                >
                  ORDER HISTORY
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setIsProfileOpen(false);
                    navigate('/');
                  }}
                  className="p-3 text-xs font-bold tracking-normal text-black hover:bg-gray-50 uppercase text-left transition-colors cursor-pointer"
                >
                  SIGN OUT
                </button>
              </div>
            )}
          </div>

          <button
            onClick={() => navigate('/cart')}
            className="text-xs font-semibold tracking-wider text-black hover:opacity-50 transition-opacity uppercase cursor-pointer"
          >
            CART [{Object.keys(build).length}]
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {children}

      {/* Bottom Bar */}
      {!isFilterOpen && !isCart && !isPreBuilts && !isReview && !isProfile && (
        <div className="fixed bottom-0 left-0 w-full bg-white border-t border-black py-3.5 z-40">
          <div className="w-full max-w-7xl mx-auto px-6 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
            <div className="justify-self-start">
              <span className="font-sans text-xs font-bold uppercase tracking-wider tabular-nums text-black whitespace-nowrap">
                TOTAL: ₹{totalPrice.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="justify-self-center">
              {progress === 100 ? (
                <button
                  onClick={handleProceedToCart}
                  className="h-11 w-64 sm:w-72 flex items-center justify-center bg-black text-white text-xs font-bold uppercase tracking-[0.2em] hover:bg-gray-900 transition-colors cursor-pointer border border-black"
                >
                  PROCEED TO CART
                </button>
              ) : (
                <div className="relative h-11 w-64 sm:w-72 border border-black bg-white flex items-center justify-center overflow-hidden">
                  {/* The Black Fill */}
                  <div
                    className="absolute top-0 left-0 h-full bg-black transition-all duration-500 ease-out"
                    style={{ width: `${progress}%` }}
                  />

                  {/* The Blended Text */}
                  <span className="relative z-10 text-white mix-blend-difference text-xs font-light uppercase tracking-[0.2em] pointer-events-none">
                    {progress === 0 ? "SELECT COMPONENTS TO BEGIN" : `PROGRESS ${progress}%`}
                  </span>
                </div>
              )}
            </div>

            <div className="justify-self-end flex flex-col lg:flex-row items-end lg:items-center gap-1 lg:gap-3">
              {(errorCount > 0 || warningCount > 0) && (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('/review')}
                    title="View compatibility details"
                    className="whitespace-nowrap font-sans text-xs font-bold uppercase tracking-wider text-black underline underline-offset-4 decoration-gray-400 hover:decoration-black transition-colors cursor-pointer"
                  >
                    {errorCount > 0
                      ? `▲ ${errorCount} ${errorCount === 1 ? 'ISSUE' : 'ISSUES'}`
                      : `! ${warningCount} WARN`}
                  </button>
                  <span className="hidden lg:inline text-gray-300 select-none">|</span>
                </>
              )}
              <span className="whitespace-nowrap font-sans text-xs font-bold uppercase tracking-wider tabular-nums text-black">
                EST. WATTAGE: {totalWattage} W
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}