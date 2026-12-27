import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';

// 1. Data Import
import { BUILD_SLOTS } from './data/constants.jsx';

// 2. Component Imports
import Layout from './components/Layout.jsx';
import BuildSpace from './pages/BuildSpace.jsx';
import PreBuilts from './pages/PreBuilts.jsx';
import PreBuiltDetail from './pages/PreBuiltDetail.jsx';
import ReviewPC from './pages/ReviewPC.jsx';
import SelectionPage from './pages/SelectionPage.jsx';
import ProductDetailsPage from './pages/ProductDetailsPage';
import FinalSummary from './pages/FinalSummary.jsx';
import CheckoutPage from './pages/CheckoutPage.jsx';

export default function App() {
  const [build, setBuild] = useState(() => {
    try {
      const raw = localStorage.getItem('pc4u_build');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  });
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // Hydrate any saved build parts missing specs or updated wattage from the live catalog
  useEffect(() => {
    const entries = Object.entries(build || {}).filter(
      ([, item]) => item && (!item.specs || Object.keys(item.specs).length === 0)
    );
    if (entries.length === 0) return;

    let isMounted = true;

    Promise.all(
      entries.map(async ([slotId, item]) => {
        try {
          const res = await fetch(`http://localhost:5000/api/hardware/${slotId}`);
          if (!res.ok) return null;
          const catalog = await res.json();
          if (!Array.isArray(catalog)) return null;
          const match = catalog.find(
            (c) =>
              (item._id && c._id === item._id) ||
              (item.name && c.name?.toUpperCase() === item.name?.toUpperCase())
          );
          return match ? [slotId, match] : null;
        } catch {
          return null;
        }
      })
    ).then((results) => {
      if (!isMounted) return;
      const updates = results.filter(Boolean);
      if (updates.length === 0) return;

      setBuild((prev) => {
        const next = { ...prev };
        for (const [slotId, freshItem] of updates) {
          next[slotId] = freshItem;
        }
        try {
          localStorage.setItem('pc4u_build', JSON.stringify(next));
        } catch {
          // Ignore localStorage write errors
        }
        return next;
      });
    });

    return () => {
      isMounted = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  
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