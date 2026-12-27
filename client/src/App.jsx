import { useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { BuildProvider, useBuild } from './context/BuildContext.jsx';

// 1. Data Import
import { BUILD_SLOTS } from './data/constants.jsx';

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

function AppRoutes() {
  const { build, setBuild } = useBuild();
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const progress = Math.round((Object.keys(build).length / BUILD_SLOTS.length) * 100);
  const totalPrice = Object.values(build).reduce((sum, item) => sum + (item.price || 0), 0);
  const totalWattage = Object.entries(build).reduce((sum, [slotId, item]) => {
    if (!item || slotId === 'psu' || slotId === 'power_supply') return sum;
    return sum + (item.wattage ?? item.tdp ?? 0);
  }, 0);

  return (
    <BrowserRouter>
      <Layout build={build} progress={progress} totalPrice={totalPrice} totalWattage={totalWattage} isFilterOpen={isFilterOpen}>
        <Routes>
          <Route path="/" element={<BuildSpace build={build} setBuild={setBuild} />} />
          <Route path="/prebuilts" element={<PreBuilts setBuild={setBuild} />} />
          <Route path="/prebuilts/:id" element={<PreBuiltDetail setBuild={setBuild} />} />
          <Route path="/review" element={<ReviewPC build={build} />} />
          <Route path="/profile" element={<Profile setBuild={setBuild} />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/select/:category" element={<SelectionPage build={build} setBuild={setBuild} isFilterOpen={isFilterOpen} setIsFilterOpen={setIsFilterOpen} />} />
          <Route path="/product/:id" element={<ProductDetailsPage build={build} setBuild={setBuild} />} />
          <Route path="/details/:category/:id" element={<ProductDetailsPage build={build} setBuild={setBuild} />} />
          <Route path="/summary" element={<FinalSummary build={build} totalPrice={totalPrice} totalWattage={totalWattage} />} />
          <Route path="/cart" element={<FinalSummary build={build} totalPrice={totalPrice} totalWattage={totalWattage} />} />
          <Route path="/checkout" element={<CheckoutPage build={build} totalPrice={totalPrice} />} />
        </Routes>
      </Layout>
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
