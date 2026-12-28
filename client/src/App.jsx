import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { BuildProvider, useBuild } from './context/BuildContext.jsx';

// 2. Component Imports
import Layout from './components/Layout.jsx';
import BuildSpace from './pages/BuildSpace.jsx';
import PreBuilts from './pages/PreBuilts.jsx';
import PreBuiltDetail from './pages/PreBuiltDetail.jsx';
import SelectionPage from './pages/SelectionPage.jsx';
import ProductDetailsPage from './pages/ProductDetailsPage';
import FinalSummary from './pages/FinalSummary.jsx';
import CheckoutPage from './pages/CheckoutPage.jsx';
import ReviewPC from './pages/ReviewPC.jsx';
import Profile from './pages/Profile.jsx';
import LoginPage from './pages/LoginPage.jsx';
import NotFound from './pages/NotFound.jsx';

function AuthLoadingGate() {
  const [showWakeHint, setShowWakeHint] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setShowWakeHint(true), 3000);
    return () => clearTimeout(timer);
  }, []);

  if (!showWakeHint) {
    return <div className="min-h-screen bg-white dark:bg-black" />;
  }

  return (
    <div className="min-h-screen bg-white dark:bg-black flex flex-col items-center justify-center px-6 text-center">
      <p className="text-xs font-mono uppercase tracking-normal text-black dark:text-white">
        WAKING SERVER...
      </p>
      <p className="text-[11px] font-mono text-gray-500 dark:text-neutral-400 normal-case mt-1">
        First load after idle may take up to a minute.
      </p>
    </div>
  );
}

function AccessGuard() {
  const { isAuthenticated, isGuest, authLoading } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return <AuthLoadingGate />;
  }

  if (!isAuthenticated && !isGuest) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}

function AuthOnlyGuard() {
  const { isAuthenticated, authLoading } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return <AuthLoadingGate />;
  }

  if (!isAuthenticated) {
    const message =
      location.pathname === '/checkout'
        ? 'Sign in to complete your order.'
        : 'Sign in to view your profile.';
    return (
      <Navigate
        to="/login"
        state={{ from: location, reason: 'auth_required', message }}
        replace
      />
    );
  }

  return <Outlet />;
}

function PublicAuthRoute({ mode }) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return <LoginPage key={mode} initialMode={mode} />;
}

function StorefrontShell({ build, progress, totalPrice, totalWattage, isFilterOpen }) {
  return (
    <Layout
      build={build}
      progress={progress}
      totalPrice={totalPrice}
      totalWattage={totalWattage}
      isFilterOpen={isFilterOpen}
    >
      <Outlet />
    </Layout>
  );
}

const CORE_KEYS = ['cpu', 'mobo', 'ram', 'storage', 'psu', 'case'];

function AppRoutes() {
  const { build, setBuild } = useBuild();
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const coreSelectedCount = CORE_KEYS.filter((key) => Boolean(build?.[key])).length;
  const progress = Math.round((coreSelectedCount / CORE_KEYS.length) * 100);
  const totalPrice = Object.values(build || {}).reduce((sum, item) => sum + (item?.price || 0), 0);
  const totalWattage = Object.entries(build || {}).reduce((sum, [slotId, item]) => {
    if (!item || slotId === 'psu' || slotId === 'power_supply') return sum;
    return sum + (item.wattage ?? item.tdp ?? 0);
  }, 0);

  return (
    <BrowserRouter>
      <Routes>
        {/* PUBLIC AUTH GATE ROUTES (NO STOREFRONT NAVBAR) */}
        <Route path="/login" element={<PublicAuthRoute mode="login" />} />
        <Route path="/register" element={<PublicAuthRoute mode="register" />} />

        {/* PROTECTED STOREFRONT ROUTES (USER OR GUEST) */}
        <Route element={<AccessGuard />}>
          <Route
            element={
              <StorefrontShell
                build={build}
                progress={progress}
                totalPrice={totalPrice}
                totalWattage={totalWattage}
                isFilterOpen={isFilterOpen}
              />
            }
          >
            <Route path="/" element={<BuildSpace build={build} setBuild={setBuild} />} />
            <Route path="/prebuilts" element={<PreBuilts setBuild={setBuild} />} />
            <Route path="/prebuilts/:id" element={<PreBuiltDetail setBuild={setBuild} />} />
            <Route path="/review" element={<ReviewPC build={build} />} />
            <Route
              path="/select/:category"
              element={
                <SelectionPage
                  build={build}
                  setBuild={setBuild}
                  isFilterOpen={isFilterOpen}
                  setIsFilterOpen={setIsFilterOpen}
                />
              }
            />
            <Route path="/product/:id" element={<ProductDetailsPage build={build} setBuild={setBuild} />} />
            <Route path="/details/:category/:id" element={<ProductDetailsPage build={build} setBuild={setBuild} />} />
            <Route path="/summary" element={<FinalSummary build={build} totalPrice={totalPrice} totalWattage={totalWattage} />} />
            <Route path="/cart" element={<FinalSummary build={build} totalPrice={totalPrice} totalWattage={totalWattage} />} />

            {/* ACCOUNT-REQUIRED ROUTES */}
            <Route element={<AuthOnlyGuard />}>
              <Route path="/profile" element={<Profile setBuild={setBuild} />} />
              <Route path="/checkout" element={<CheckoutPage build={build} totalPrice={totalPrice} />} />
            </Route>
          </Route>
        </Route>

        {/* MONOCHROME 404 CATCH-ALL (OUTSIDE LAYOUT) */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BuildProvider>
        <AppRoutes />
      </BuildProvider>
    </AuthProvider>
  );
}
