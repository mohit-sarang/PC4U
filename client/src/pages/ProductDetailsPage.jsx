import { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { BUILD_SLOTS } from '../data/constants.jsx';

const SPEC_LABELS = {
  memoryType: 'MEMORY TYPE',
  psuWattage: 'RATED WATTAGE',
  supportedFormFactors: 'FORM FACTOR SUPPORT',
  integratedGraphics: 'INTEGRATED GRAPHICS',
  baseBoostClock: 'BASE / BOOST CLOCK',
  m2Slots: 'M.2 SLOTS',
  pcieGen: 'PCIE GEN',
  recommendedPsuW: 'RECOMMENDED PSU',
  supportedSockets: 'SUPPORTED SOCKETS',
  caseType: 'CASE TYPE',
};

function formatSpecLabel(key) {
  if (SPEC_LABELS[key]) return SPEC_LABELS[key];
  return key.replace(/([a-z])([A-Z])/g, '$1 $2').toUpperCase();
}

function formatSpecValue(key, value) {
  if (typeof value === 'boolean') return value ? 'YES' : 'NO';
  if (Array.isArray(value)) return value.join(' / ');
  if (key === 'psuWattage' || key === 'recommendedPsuW') return `${value} W`;
  return String(value);
}

function hasPopulatedSpecs(product) {
  return Boolean(product?.specs && Object.keys(product.specs).length > 0);
}

function buildFallbackSpecs(product) {
  if (!product) return {};
  if (hasPopulatedSpecs(product)) return product.specs;
  const fallback = {};
  if (product.socketType) fallback.socket = product.socketType;
  if (product.coreCount) {
    fallback.cores = product.threadCount
      ? `${product.coreCount} Cores (${product.threadCount} Threads)`
      : `${product.coreCount} Cores`;
  }
  if (product.memoryType) fallback.memoryType = product.memoryType;
  if (product.formFactor) fallback.formFactor = product.formFactor;
  if (product.capacity) fallback.capacity = product.capacity;
  if (product.speed) fallback.speed = product.speed;
  if (product.vram) fallback.vram = product.vram;
  if (product.type) fallback.type = product.type;
  if (product.efficiencyRating) fallback.efficiency = product.efficiencyRating;
  if (product.motherboardSupport) fallback.supportedFormFactors = product.motherboardSupport;
  if (product.tdp || product.wattage) fallback.wattage = `${product.tdp || product.wattage} W`;
  return fallback;
}

export default function ProductDetailsPage({ build = {}, setBuild }) {
  const { category: categoryParam, id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  // Initialize state with router data if available
  const [item, setItem] = useState(location.state?.item || null);
  const [isLoading, setIsLoading] = useState(!item);

  const category = categoryParam || location.state?.item?.category || (item && item.category) || Object.keys(build || {}).find(cat => (build[cat]?._id === id || build[cat]?.id === id));
  const slotInfo = BUILD_SLOTS.find(s => s.id === category);

  // Always resolve fresh component from API if missing or if specs are missing/empty
  useEffect(() => {
    if (!id) return;
    if (item && hasPopulatedSpecs(item)) return;

    let isMounted = true;
    const endpoint = category
      ? `http://localhost:5000/api/hardware/${category}/${id}`
      : `http://localhost:5000/api/hardware/item/${id}`;

    fetch(endpoint)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!isMounted) return;
        if (data && (data._id || data.id)) {
          setItem(data);
        }
        setIsLoading(false);
      })
      .catch((err) => {
        console.error('Failed to fetch item:', err);
        if (!isMounted) return;
        setIsLoading(false);
        if (!item) {
          if (category) {
            navigate(`/select/${category}`);
          } else {
            navigate('/');
          }
        }
      });

    return () => {
      isMounted = false;
    };
  }, [category, id, item, navigate]);

  // Check if product is equipped in current build
  const isEquipped = Boolean(
    item && (
      (category && (build?.[category]?._id === item._id || build?.[category]?.id === item._id || build?.[category]?.name === item.name)) ||
      Object.values(build || {}).some(b => (b?._id && b._id === item._id) || (b?.name && b.name === item.name))
    )
  );

  // The actual equip function
  const handleEquip = () => {
    const targetCategory = category || item?.category;
    if (targetCategory && item) {
      setBuild(prev => ({ ...prev, [targetCategory]: item }));
      navigate('/');
    }
  };

  if (isLoading) {
    return (
      <div className="w-full flex-grow flex justify-center items-center mt-32">
        <span className="text-xs text-gray-500 uppercase tracking-widest animate-pulse font-bold">
          [ ESTABLISHING HARDWARE UPLINK... ]
        </span>
      </div>
    );
  }

  if (!item) return null;

  const specEntries = Object.entries(buildFallbackSpecs(item));

  return (
    <main className="w-full flex-grow px-8 lg:px-12 mt-8 pb-12 relative bg-white text-black">

      {/* DIRECTORY BREADCRUMB STRIP (EXACT MATCH WITH SELECTION PAGE) */}
      <div className="w-full flex items-center mb-8 border-b border-gray-300 pb-4 gap-3 uppercase tracking-tighter">
        <button
          onClick={() => navigate('/')}
          className="text-xl md:text-2xl font-bold text-gray-500 hover:text-black transition-colors cursor-pointer shrink-0"
        >
          BUILD SPACE
        </button>

        <span className="text-xl md:text-2xl text-gray-400 font-light">/</span>

        {category && (
          <>
            <button
              onClick={() => navigate(`/select/${category}`)}
              className="text-xl md:text-2xl font-bold text-gray-500 hover:text-black transition-colors cursor-pointer shrink-0"
            >
              {slotInfo?.name || category}
            </button>

            <span className="text-xl md:text-2xl text-gray-400 font-light">/</span>
          </>
        )}

        <h1 className="text-xl md:text-2xl font-bold text-black leading-none mt-[2px] truncate" title={item.name}>
          {item.name}
        </h1>
      </div>

      {/* 2-COLUMN PDP GRID (STRETCHED EQUAL HEIGHT) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-10 lg:gap-16 items-stretch">

        {/* LEFT: IMAGE FRAME */}
        <div className="border border-black bg-white w-full min-h-[440px] md:min-h-[480px] h-full flex items-center justify-center p-8">
          {item.imageURL ? (
            <img
              src={item.imageURL}
              alt={item.name}
              className="max-h-[420px] w-full object-contain transition-transform duration-300 hover:scale-105"
            />
          ) : (
            <span className="text-xs text-gray-400 uppercase tracking-widest text-center font-bold">
              TRANSPARENT_RENDER.PNG<br />
              <span className="text-[10px]">[ DATA MISSING ]</span>
            </span>
          )}
        </div>

        {/* RIGHT: DETAILS + FLUSH BOTTOM ACTION BUTTON */}
        <div className="flex flex-col justify-between h-full">
          <div>
            {/* Brand & Model Header */}
            <div className="pb-5 border-b border-gray-200">
              <h2 className="text-3xl md:text-4xl font-black uppercase tracking-tight leading-none text-black">
                {item.brand}
              </h2>
              <h3 className="text-lg md:text-xl font-bold uppercase tracking-tight text-gray-500 mt-1.5">
                {item.name}
              </h3>
            </div>

            {/* Price Row */}
            <div className="py-4 border-b border-black flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-widest text-gray-500 font-sans">
                PRICE
              </span>
              <span className="text-2xl font-black tabular-nums text-black">
                ₹{item.price.toLocaleString('en-IN')}
              </span>
            </div>

            {/* Open Specifications List */}
            <div className="mt-6">
              <h4 className="text-xs font-black uppercase tracking-[0.12em] text-black pb-2.5 border-b border-gray-200">
                SPECIFICATIONS
              </h4>

              {specEntries.length > 0 ? (
                <ul className="divide-y divide-gray-200 border-b border-gray-200">
                  {specEntries.map(([key, value]) => (
                    <li key={key} className="py-2.5 flex items-center justify-between gap-4">
                      <span className="text-xs font-bold uppercase tracking-wider text-gray-500 font-sans">
                        {formatSpecLabel(key)}
                      </span>
                      <span className="text-xs md:text-sm font-bold uppercase text-black text-right tabular-nums">
                        {formatSpecValue(key, value)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="py-3 text-xs text-gray-400 border-b border-gray-200">
                  No specifications available
                </div>
              )}
            </div>
          </div>

          {/* Action Button */}
          <div className="mt-auto pt-8 mb-0">
            {isEquipped ? (
              <button
                disabled
                className="w-full h-12 bg-white text-gray-400 border border-gray-300 text-xs font-black uppercase tracking-[0.2em] cursor-default"
              >
                SELECTED
              </button>
            ) : (
              <button
                onClick={handleEquip}
                className="w-full h-12 bg-black text-white border border-black text-xs font-black uppercase tracking-[0.2em] hover:bg-gray-900 transition-colors cursor-pointer"
              >
                ADD TO CART
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}