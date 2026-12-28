import { useState, useEffect } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { BUILD_SLOTS } from '../data/constants.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useBuild } from '../context/BuildContext.jsx';
import {
  normalizeInitialPhone,
  sanitizePinCode,
  maskPhoneInput,
  maskPinCodeInput,
  maskLettersOnlyInput,
  validateFullName,
  validatePhone,
  validatePinCode,
  validateStreet,
  validateCityOrState,
  validatePassword,
} from '../utils/validation.js';
import { downloadOrderInvoice } from '../utils/invoiceGenerator.js';
import PartImage from '../components/PartImage.jsx';

function formatDate(dateStr) {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatPaymentMethod(method) {
  const map = {
    upi: 'UPI / QR CODE',
    card: 'CREDIT / DEBIT CARD',
    netbanking: 'NET BANKING',
    cod: 'CASH ON DELIVERY',
  };
  return map[method] || String(method || 'UPI').toUpperCase();
}

const LABEL_CLASS = 'block text-[11px] font-bold uppercase tracking-normal text-gray-500 mb-1.5';
const CANONICAL_SLOTS = ['processor', 'motherboard', 'ram', 'storage', 'gpu', 'psu', 'case', 'cooling'];

const ORDER_SLOT_LABELS = {
  processor: 'PROCESSOR',
  motherboard: 'MOTHERBOARD',
  ram: 'MEMORY',
  storage: 'STORAGE',
  gpu: 'GRAPHICS CARD',
  psu: 'POWER SUPPLY',
  case: 'CASE',
  cooling: 'COOLING',
};

const SLOT_ALIASES = {
  processor: ['processor', 'cpu'],
  motherboard: ['motherboard', 'mobo'],
  ram: ['ram', 'memory'],
  storage: ['storage', 'ssd'],
  gpu: ['gpu', 'graphicsCard', 'graphics', 'videoCard'],
  psu: ['psu', 'powerSupply'],
  case: ['case', 'cabinet', 'chassis'],
  cooling: ['cooling', 'cooler', 'cpuCooler'],
};

function getSlotPart(components, canonicalKey) {
  if (!components) return null;
  const aliases = SLOT_ALIASES[canonicalKey] || [canonicalKey];
  if (Array.isArray(components)) {
    const lowerAliases = aliases.map((a) => a.toLowerCase());
    return (
      components.find((item) => {
        const cat = String(item?.category || item?.slot || item?.type || '').toLowerCase();
        return lowerAliases.includes(cat);
      }) || null
    );
  }
  for (const key of aliases) {
    if (components[key]) return components[key];
  }
  return null;
}

function getPartImage(part) {
  const raw =
    part?.image ||
    part?.imageUrl ||
    part?.imageURL ||
    part?.img ||
    part?.thumbnail ||
    part?.images?.[0] ||
    '';
  if (!raw || typeof raw !== 'string') return '';
  if (raw.startsWith('/')) return `http://localhost:5000${raw}`;
  return raw;
}

export default function Profile({ setBuild }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, token, isAuthenticated, logout, updateUser } = useAuth();
  const { activeSavedBuildId, setActiveSavedBuildId, loadSavedBuild } = useBuild();

  const rawTab = searchParams.get('tab');
  const activeTab =
    rawTab === 'builds' || rawTab === 'published' || rawTab === 'orders' ? rawTab : 'settings';

  const [savedBuilds, setSavedBuilds] = useState([]);
  const [publishedBuilds, setPublishedBuilds] = useState([]);
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [confirmPublishedDeleteId, setConfirmPublishedDeleteId] = useState(null);
  const [deletingPublishedId, setDeletingPublishedId] = useState(null);
  const [publishedDeleteErrors, setPublishedDeleteErrors] = useState({});

  // Account Settings state
  const [profileForm, setProfileForm] = useState(() => ({
    name: String(user?.name || '').toUpperCase(),
    phone: normalizeInitialPhone(user?.phone || ''),
    street: String(user?.address?.street || '').toUpperCase(),
    city: String(user?.address?.city || '').toUpperCase(),
    state: String(user?.address?.state || '').toUpperCase(),
    pinCode: sanitizePinCode(user?.address?.pinCode || ''),
  }));
  const [profileErrors, setProfileErrors] = useState({});
  const [profileStatus, setProfileStatus] = useState({ type: '', text: '' });
  const [profileSaving, setProfileSaving] = useState(false);

  // Password state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordStatus, setPasswordStatus] = useState({ type: '', text: '' });
  const [passwordSaving, setPasswordSaving] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !token) return;
    let isMounted = true;

    const headers = { Authorization: `Bearer ${token}` };

    Promise.all([
      fetch('http://localhost:5000/api/builds/saved', { headers }).then((r) => (r.ok ? r.json() : [])),
      fetch('http://localhost:5000/api/prebuilts/mine', { headers }).then((r) => (r.ok ? r.json() : [])),
      fetch('http://localhost:5000/api/orders/my', { headers }).then((r) => (r.ok ? r.json() : [])),
      fetch('http://localhost:5000/api/users/profile', { headers }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([buildsData, publishedData, ordersData, userData]) => {
        if (!isMounted) return;
        if (Array.isArray(buildsData)) setSavedBuilds(buildsData);
        if (Array.isArray(publishedData)) setPublishedBuilds(publishedData);
        if (Array.isArray(ordersData)) setOrders(ordersData);
        if (userData && userData.email) {
          updateUser(userData);
          setProfileForm({
            name: String(userData.name || '').toUpperCase(),
            phone: normalizeInitialPhone(userData.phone || ''),
            street: String(userData.address?.street || '').toUpperCase(),
            city: String(userData.address?.city || '').toUpperCase(),
            state: String(userData.address?.state || '').toUpperCase(),
            pinCode: sanitizePinCode(userData.address?.pinCode || ''),
          });
        }
        setIsLoading(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, token]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: '/profile' }} replace />;
  }

  const handleTabChange = (tab) => {
    setConfirmDeleteId(null);
    setConfirmPublishedDeleteId(null);
    setSearchParams({ tab });
  };

  const handleSignOut = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const handleLoadInBuildSpace = (savedOrComponents) => {
    if (savedOrComponents && savedOrComponents.components) {
      loadSavedBuild(savedOrComponents);
    } else {
      setBuild(savedOrComponents || {});
    }
    navigate('/');
  };

  const handleOpenInCart = (saved) => {
    loadSavedBuild(saved);
    navigate('/cart');
  };

  const handleDeleteBuild = async (id) => {
    try {
      const res = await fetch(`http://localhost:5000/api/builds/saved/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setSavedBuilds((prev) => prev.filter((b) => String(b._id || b.id) !== String(id)));
        if (activeSavedBuildId && String(activeSavedBuildId) === String(id)) {
          setActiveSavedBuildId(null);
        }
      }
    } catch (err) {
      console.error('Failed to delete saved build:', err);
    } finally {
      setConfirmDeleteId(null);
    }
  };

  const handleDeletePublishedBuild = async (id) => {
    if (deletingPublishedId) return;
    setDeletingPublishedId(id);
    setPublishedDeleteErrors((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });

    try {
      const res = await fetch(`http://localhost:5000/api/prebuilts/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || data?.error || 'Failed to delete build.');
      }
      setPublishedBuilds((prev) => prev.filter((b) => String(b._id || b.id) !== String(id)));
    } catch (err) {
      setPublishedDeleteErrors((prev) => ({
        ...prev,
        [id]: err?.message || 'Failed to delete build.',
      }));
    } finally {
      setDeletingPublishedId(null);
      setConfirmPublishedDeleteId(null);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileStatus({ type: '', text: '' });

    const nextErrors = {};
    const nameErr = validateFullName(profileForm.name);
    if (nameErr) nextErrors.fullName = nameErr;

    const phoneErr = validatePhone(profileForm.phone, { required: false });
    if (phoneErr) nextErrors.phone = phoneErr;

    const pinErr = validatePinCode(profileForm.pinCode, { required: false });
    if (pinErr) nextErrors.pinCode = pinErr;

    const streetErr = validateStreet(profileForm.street, { required: false });
    if (streetErr) nextErrors.street = streetErr;

    const cityErr = validateCityOrState(profileForm.city, 'City', { required: false });
    if (cityErr) nextErrors.city = cityErr;

    const stateErr = validateCityOrState(profileForm.state, 'State', { required: false });
    if (stateErr) nextErrors.state = stateErr;

    if (Object.keys(nextErrors).length > 0) {
      setProfileErrors(nextErrors);
      return;
    }

    setProfileErrors({});
    setProfileSaving(true);

    try {
      const res = await fetch('http://localhost:5000/api/users/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: profileForm.name.trim().toUpperCase(),
          phone: profileForm.phone.trim(),
          address: {
            street: profileForm.street.trim().toUpperCase(),
            city: profileForm.city.trim().toUpperCase(),
            state: profileForm.state.trim().toUpperCase(),
            pinCode: profileForm.pinCode.trim(),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.errors) {
          setProfileErrors(data.errors);
        }
        throw new Error(data?.message || data?.error || 'Failed to update profile.');
      }
      updateUser(data);
      setProfileStatus({ type: 'success', text: 'Changes saved.' });
    } catch (err) {
      setProfileStatus({ type: 'error', text: err.message || 'Failed to save changes.' });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setPasswordStatus({ type: '', text: '' });

    const nextErrors = {};
    if (!passwordForm.currentPassword) {
      nextErrors.currentPassword = 'Enter your current password.';
    }
    const newPassErr = validatePassword(passwordForm.newPassword);
    if (newPassErr) {
      nextErrors.newPassword = newPassErr;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      nextErrors.confirmPassword = 'New passwords do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setPasswordErrors(nextErrors);
      return;
    }

    setPasswordErrors({});
    setPasswordSaving(true);
    try {
      const res = await fetch('http://localhost:5000/api/users/password', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.errors) {
          setPasswordErrors(data.errors);
        }
        throw new Error(data?.message || data?.error || 'Failed to update password.');
      }
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordStatus({ type: 'success', text: 'Password updated.' });
    } catch (err) {
      setPasswordStatus({ type: 'error', text: err.message || 'Failed to update password.' });
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <main className="w-full px-4 pt-5 pb-8 md:px-8 lg:px-12 md:mt-8 md:pt-0 md:pb-16 bg-white text-black">
      {/* MOBILE HEADER + 2x2 SEGMENTED TAB GRID (< md) */}
      <div className="md:hidden">
        <div className="mb-4">
          <h1 className="text-2xl font-black uppercase tracking-normal text-black leading-none">
            {user?.name || 'ACCOUNT'}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
            <span className="break-all">{user?.email}</span>
            <span className="text-gray-300 select-none">•</span>
            <button
              type="button"
              onClick={handleSignOut}
              className="font-black uppercase tracking-normal text-black hover:underline cursor-pointer"
            >
              SIGN OUT
            </button>
          </div>
        </div>

        <nav className="grid grid-cols-2 border-t border-l border-black mb-6">
          {[
            { id: 'settings', label: 'ACCOUNT SETTINGS' },
            { id: 'builds', label: `SAVED BUILDS (${savedBuilds.length})` },
            { id: 'published', label: `PUBLISHED BUILDS (${publishedBuilds.length})` },
            { id: 'orders', label: `ORDER HISTORY (${orders.length})` },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`border-r border-b border-black px-2 py-2.5 text-[10px] font-bold uppercase tracking-normal tabular-nums text-center leading-tight min-w-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-black text-white'
                    : 'bg-white text-gray-500 hover:text-black'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* DESKTOP SINGLE-ROW MERGED HEADER + TAB BAR (OPTION B, >= md) */}
      <header className="hidden md:flex border-b border-gray-200 mb-10 flex-row items-end justify-between gap-6">
        <nav className="flex flex-wrap items-center gap-6 md:gap-8">
          <button
            type="button"
            onClick={() => handleTabChange('settings')}
            className={
              activeTab === 'settings'
                ? 'pb-4 text-sm font-black uppercase tracking-normal text-black border-b-2 border-black -mb-[1px] cursor-pointer whitespace-nowrap'
                : 'pb-4 text-sm font-bold uppercase tracking-normal text-gray-400 hover:text-black transition-colors border-b-2 border-transparent -mb-[1px] cursor-pointer whitespace-nowrap'
            }
          >
            ACCOUNT SETTINGS
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('builds')}
            className={
              activeTab === 'builds'
                ? 'pb-4 text-sm font-black uppercase tracking-normal text-black border-b-2 border-black -mb-[1px] cursor-pointer whitespace-nowrap'
                : 'pb-4 text-sm font-bold uppercase tracking-normal text-gray-400 hover:text-black transition-colors border-b-2 border-transparent -mb-[1px] cursor-pointer whitespace-nowrap'
            }
          >
            SAVED BUILDS ({savedBuilds.length})
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('published')}
            className={
              activeTab === 'published'
                ? 'pb-4 text-sm font-black uppercase tracking-normal text-black border-b-2 border-black -mb-[1px] cursor-pointer whitespace-nowrap'
                : 'pb-4 text-sm font-bold uppercase tracking-normal text-gray-400 hover:text-black transition-colors border-b-2 border-transparent -mb-[1px] cursor-pointer whitespace-nowrap'
            }
          >
            PUBLISHED BUILDS ({publishedBuilds.length})
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('orders')}
            className={
              activeTab === 'orders'
                ? 'pb-4 text-sm font-black uppercase tracking-normal text-black border-b-2 border-black -mb-[1px] cursor-pointer whitespace-nowrap'
                : 'pb-4 text-sm font-bold uppercase tracking-normal text-gray-400 hover:text-black transition-colors border-b-2 border-transparent -mb-[1px] cursor-pointer whitespace-nowrap'
            }
          >
            ORDER HISTORY ({orders.length})
          </button>
        </nav>

        <div className="pb-3.5 md:text-right">
          <h1 className="text-xl md:text-2xl font-black uppercase tracking-normal text-black leading-none">
            {user?.name || 'ACCOUNT'}
          </h1>
          <div className="mt-1.5 flex items-center md:justify-end gap-2 text-xs text-gray-500">
            <span>{user?.email}</span>
            <span className="text-gray-300 select-none">•</span>
            <button
              type="button"
              onClick={handleSignOut}
              className="font-black uppercase tracking-normal text-black hover:underline cursor-pointer"
            >
              SIGN OUT
            </button>
          </div>
        </div>
      </header>

      {/* TAB 1: SAVED BUILDS */}
      {activeTab === 'builds' && (
        isLoading ? (
          <div className="py-16 text-center font-mono text-xs text-gray-500 uppercase">
            LOADING SAVED BUILDS...
          </div>
        ) : savedBuilds.length === 0 ? (
          <div className="py-16 text-center bg-white">
            <p className="text-sm text-gray-600 mb-6">
              No saved builds yet.
            </p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="h-10 px-6 border border-black bg-white text-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer"
            >
              GO TO BUILD SPACE
            </button>
          </div>
        ) : (
          <div className="space-y-12">
            {savedBuilds.map((saved) => {
              const id = String(saved._id || saved.id);
              const isConfirming = confirmDeleteId === id;

              return (
                <article key={id} className="bg-white">
                  <div className="pb-3 mb-5 border-b border-black flex flex-wrap items-baseline justify-between gap-4">
                    <div className="flex flex-wrap items-baseline gap-3">
                      <h2 className="text-sm md:text-base font-black uppercase tracking-normal text-black">
                        {saved.name}
                      </h2>
                      <span className="text-xs font-mono uppercase text-gray-500 tabular-nums">
                        SAVED {formatDate(saved.createdAt)}  •  {saved.estimatedWattage || 0} W
                      </span>
                    </div>
                    <span className="text-lg font-black tabular-nums text-black">
                      ₹{(saved.totalPrice || 0).toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
                    {CANONICAL_SLOTS.map((slotId) => {
                      const slotMeta = BUILD_SLOTS.find((s) => s.id === slotId);
                      const slotLabel = slotId === 'ram' ? 'RAM' : (slotMeta?.name || slotId.toUpperCase());
                      const part = getSlotPart(saved.components, slotId);
                      const imgSrc = getPartImage(part);

                      return (
                        <div
                          key={slotId}
                          className="border border-gray-300 bg-white flex flex-col hover:border-black transition-colors min-w-0"
                        >
                          <div
                            className={`aspect-square p-2.5 border-b border-gray-200 flex items-center justify-center overflow-hidden ${
                              part ? 'bg-[#FAFAFA]' : 'bg-gray-50'
                            }`}
                          >
                            {part ? (
                              <PartImage
                                src={imgSrc}
                                alt={part.name || slotLabel}
                                fallbackLabel={slotId.toUpperCase()}
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <span className="text-[9px] font-mono uppercase text-gray-400 select-none">
                                NONE
                              </span>
                            )}
                          </div>
                          <div className="p-2 bg-white min-w-0">
                            <span className="block text-[10px] font-bold uppercase tracking-normal text-gray-400 truncate">
                              {slotLabel}
                            </span>
                            <span
                              title={part?.name || ''}
                              className="block text-[11px] font-bold uppercase tracking-normal text-black truncate mt-0.5"
                            >
                              {part?.name || '—'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-4 pt-4 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => handleOpenInCart(saved)}
                        className="h-10 px-5 sm:px-6 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center"
                      >
                        BUY
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadInBuildSpace(saved)}
                        className="h-10 px-4 sm:px-6 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center whitespace-nowrap"
                      >
                        LOAD IN BUILD SPACE
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDeleteBuild(id)}
                            className="text-xs font-black uppercase tracking-normal text-black underline cursor-pointer"
                          >
                            CONFIRM DELETE?
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-xs font-bold uppercase text-gray-400 hover:text-black cursor-pointer"
                          >
                            CANCEL
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(id)}
                          className="text-xs font-bold uppercase tracking-normal text-gray-400 hover:text-black transition-colors cursor-pointer"
                        >
                          DELETE
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}

      {/* TAB: PUBLISHED BUILDS */}
      {activeTab === 'published' && (
        isLoading ? (
          <div className="py-16 text-center font-mono text-xs text-gray-500 uppercase">
            LOADING PUBLISHED BUILDS...
          </div>
        ) : publishedBuilds.length === 0 ? (
          <div className="py-16 text-center bg-white">
            <p className="font-mono text-xs font-bold uppercase tracking-widest text-gray-500 mb-4">
              NO PUBLISHED BUILDS YET.
            </p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs font-black uppercase tracking-normal text-black underline underline-offset-4 hover:opacity-70 cursor-pointer"
            >
              BUILD ONE IN BUILD SPACE →
            </button>
          </div>
        ) : (
          <div className="space-y-12">
            {publishedBuilds.map((pub) => {
              const id = String(pub._id || pub.id);
              const isConfirming = confirmPublishedDeleteId === id;
              const avgStr = (pub.averageRating ?? pub.rating ?? 0).toFixed(1);

              return (
                <article key={id} className="bg-white">
                  <div className="pb-3 mb-5 border-b border-black flex flex-wrap items-baseline justify-between gap-4">
                    <div className="flex flex-wrap items-baseline gap-3">
                      <h2 className="text-sm md:text-base font-black uppercase tracking-normal text-black">
                        {pub.name}
                      </h2>
                      <span className="text-xs font-mono uppercase text-gray-500 tabular-nums">
                        PUBLISHED {formatDate(pub.createdAt || pub.publishedAt)}  •  {pub.totalWattage || 0} W
                      </span>
                    </div>
                    <div className="flex items-baseline gap-4">
                      <span className="text-xs font-mono font-bold text-gray-500 tabular-nums">
                        ★ {avgStr} ({pub.ratingCount || 0})
                      </span>
                      <span className="text-lg font-black tabular-nums text-black">
                        ₹{(pub.totalPrice || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
                    {CANONICAL_SLOTS.map((slotId) => {
                      const slotMeta = BUILD_SLOTS.find((s) => s.id === slotId);
                      const slotLabel = slotId === 'ram' ? 'RAM' : (slotMeta?.name || slotId.toUpperCase());
                      const part = getSlotPart(pub.components, slotId);
                      const imgSrc = getPartImage(part);

                      return (
                        <div
                          key={slotId}
                          className="border border-gray-300 bg-white flex flex-col hover:border-black transition-colors min-w-0"
                        >
                          <div
                            className={`aspect-square p-2.5 border-b border-gray-200 flex items-center justify-center overflow-hidden ${
                              part ? 'bg-[#FAFAFA]' : 'bg-gray-50'
                            }`}
                          >
                            {part ? (
                              <PartImage
                                src={imgSrc}
                                alt={part.name || slotLabel}
                                fallbackLabel={slotId.toUpperCase()}
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <span className="text-[9px] font-mono uppercase text-gray-400 select-none">
                                NONE
                              </span>
                            )}
                          </div>
                          <div className="p-2 bg-white min-w-0">
                            <span className="block text-[10px] font-bold uppercase tracking-normal text-gray-400 truncate">
                              {slotLabel}
                            </span>
                            <span
                              title={part?.name || ''}
                              className="block text-[11px] font-bold uppercase tracking-normal text-black truncate mt-0.5"
                            >
                              {part?.name || '—'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-4 pt-4 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => handleOpenInCart({ name: pub.name, components: pub.components })}
                        className="h-10 px-5 sm:px-6 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center"
                      >
                        BUY
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadInBuildSpace({ name: pub.name, components: pub.components })}
                        className="h-10 px-4 sm:px-6 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center whitespace-nowrap"
                      >
                        LOAD IN BUILD SPACE
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      {publishedDeleteErrors[id] && (
                        <span className="text-xs font-mono text-black">
                          ▲ {publishedDeleteErrors[id]}
                        </span>
                      )}
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingPublishedId === id}
                            onClick={() => handleDeletePublishedBuild(id)}
                            className="text-xs font-black uppercase tracking-normal text-black underline cursor-pointer disabled:opacity-50"
                          >
                            {deletingPublishedId === id ? 'DELETING...' : 'CONFIRM'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmPublishedDeleteId(null)}
                            className="text-xs font-bold uppercase text-gray-400 hover:text-black cursor-pointer"
                          >
                            CANCEL
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmPublishedDeleteId(id)}
                          className="text-xs font-bold uppercase tracking-normal text-gray-400 hover:text-black transition-colors cursor-pointer"
                        >
                          DELETE
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}

      {/* TAB 2: ORDER HISTORY */}
      {activeTab === 'orders' && (
        isLoading ? (
          <div className="py-16 text-center font-mono text-xs text-gray-500 uppercase">
            LOADING ORDER HISTORY...
          </div>
        ) : orders.length === 0 ? (
          <div className="py-16 text-center bg-white">
            <p className="text-sm text-gray-600 mb-6">
              No orders placed yet.
            </p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="h-10 px-6 border border-black bg-white text-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer"
            >
              START BUILDING
            </button>
          </div>
        ) : (
          <div className="space-y-12">
            {orders.map((order) => {
              const subtotal =
                typeof order.subtotal === 'number'
                  ? order.subtotal
                  : typeof order.totalPrice === 'number'
                    ? order.totalPrice
                    : 0;
              const orderTotal = typeof order.totalPrice === 'number' ? order.totalPrice : subtotal;
              const gst = Math.round(orderTotal - orderTotal / 1.18);

              return (
                <article key={order._id || order.orderId} className="bg-white">
                  <div className="pb-3 mb-4 border-b border-black flex flex-wrap items-baseline justify-between gap-2 sm:gap-4">
                    <div className="flex flex-wrap items-baseline gap-2 sm:gap-3 min-w-0">
                      <h2 className="text-sm md:text-base font-black uppercase font-mono text-black break-all sm:break-normal">
                        ORDER #{order.orderId}
                      </h2>
                      <span className="text-xs font-mono uppercase text-gray-500">
                        {formatDate(order.createdAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-4">
                      <span className="px-2.5 py-0.5 border border-gray-300 text-[11px] font-bold uppercase tracking-normal text-black">
                        {order.status || 'PLACED'}
                      </span>
                      <span className="text-lg font-black tabular-nums text-black">
                        ₹{(order.totalPrice || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-[1.75fr_1fr] gap-5 items-stretch">
                    {/* LEFT COLUMN — 8-SLOT COMPONENTS */}
                    <div className="border border-gray-300 bg-white divide-y divide-gray-200 flex flex-col justify-between">
                      {CANONICAL_SLOTS.map((slotId) => {
                        const part = getSlotPart(order.items, slotId);
                        const fullPartName = part
                          ? `${part.brand ? `${part.brand} ` : ''}${part.name}`
                          : '';

                        return (
                          <div
                            key={slotId}
                            className="px-3 sm:px-4 py-2.5 grid grid-cols-[96px_1fr_auto] sm:grid-cols-[115px_1fr_auto] items-center gap-2 sm:gap-3"
                          >
                            <span className="text-[11px] font-bold uppercase tracking-normal text-gray-400">
                              {ORDER_SLOT_LABELS[slotId]}
                            </span>
                            <span
                              title={fullPartName}
                              className="text-xs font-bold uppercase tracking-normal text-black truncate"
                            >
                              {fullPartName || '—'}
                            </span>
                            <span className="text-xs font-bold tabular-nums text-black text-right">
                              {part ? `₹${(part.price || 0).toLocaleString('en-IN')}` : '—'}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* RIGHT COLUMN — DELIVERY, PAYMENT SUMMARY & INVOICE */}
                    <div className="border border-gray-300 bg-white flex flex-col justify-between">
                      <div className="p-4 border-b border-gray-200">
                        <p className="text-[10px] font-bold uppercase tracking-normal text-gray-400 mb-1.5">
                          DELIVER TO
                        </p>
                        <p className="text-xs font-black uppercase text-black">
                          {order.shipping?.fullName || '—'}
                        </p>
                        <p className="text-xs uppercase text-gray-600 leading-relaxed mt-1">
                          {order.shipping?.street}
                          <br />
                          {[order.shipping?.city, order.shipping?.state].filter(Boolean).join(', ')}
                          {order.shipping?.pinCode ? ` - ${order.shipping.pinCode}` : ''}
                        </p>
                        {order.shipping?.phone && (
                          <p className="text-xs font-mono text-gray-600 mt-1">
                            +91 {order.shipping.phone}
                          </p>
                        )}
                      </div>

                      <div className="p-4 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-gray-400 font-bold uppercase text-[11px]">
                            PAYMENT
                          </span>
                          <span className="font-bold uppercase text-black text-right">
                            {formatPaymentMethod(order.paymentMethod)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-gray-400 font-bold uppercase text-[11px]">
                            SUBTOTAL
                          </span>
                          <span className="font-bold tabular-nums text-black">
                            ₹{subtotal.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-gray-400 font-bold uppercase text-[11px]">
                            SHIPPING
                          </span>
                          <span className="font-bold uppercase text-black">
                            FREE
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-gray-400 font-bold uppercase text-[11px]">
                            GST (18% INCL.)
                          </span>
                          <span className="font-mono tabular-nums text-gray-500">
                            ₹{gst.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>

                      <div className="p-4 pt-3 border-t border-gray-200 mt-auto">
                        <button
                          type="button"
                          onClick={() => downloadOrderInvoice(order)}
                          className="w-full h-10 px-4 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center gap-2"
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="square"
                            strokeLinejoin="miter"
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          >
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" y1="15" x2="12" y2="3" />
                          </svg>
                          <span>DOWNLOAD INVOICE</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}

      {/* TAB 3: ACCOUNT SETTINGS */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-8 md:gap-12 lg:gap-16 items-stretch">
          {/* LEFT COLUMN: PROFILE & SHIPPING ADDRESS */}
          <form noValidate onSubmit={handleSaveProfile} className="flex flex-col justify-between h-full">
            <div>
              <div className="pb-2.5 md:pb-3 mb-4 md:mb-6 border-b border-black flex items-center justify-between gap-4">
                <h2 className="text-sm font-black uppercase tracking-normal text-black">
                  PROFILE DETAILS
                </h2>
                {profileStatus.text && (
                  <span className="text-xs font-mono text-black">
                    {profileStatus.type === 'error' ? `▲ ${profileStatus.text}` : profileStatus.text}
                  </span>
                )}
              </div>

              <div className="space-y-3.5 md:space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 md:gap-4">
                  <div>
                    <label htmlFor="prof-name" className={LABEL_CLASS}>FULL NAME</label>
                    <input
                      id="prof-name"
                      type="text"
                      maxLength={60}
                      placeholder="Enter your full name"
                      value={profileForm.name}
                      onChange={(e) => {
                        const input = e.target;
                        const cursor = input.selectionStart;
                        const raw = input.value;
                        const { value, warning } = maskLettersOnlyInput(raw);
                        const nextVal = value.toUpperCase();
                        const nextCursor = Math.max(0, (cursor ?? 0) - (raw.length - nextVal.length));
                        setProfileForm({ ...profileForm, name: nextVal });
                        setProfileErrors((p) => ({ ...p, fullName: warning }));
                        requestAnimationFrame(() => {
                          if (document.activeElement === input) {
                            input.setSelectionRange(nextCursor, nextCursor);
                          }
                        });
                      }}
                      onBlur={() => {
                        const err = validateFullName(profileForm.name);
                        setProfileErrors((p) => ({ ...p, fullName: err }));
                      }}
                      className={`w-full h-10 md:h-11 px-3.5 border ${profileErrors.fullName ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium uppercase placeholder:normal-case text-black placeholder:text-gray-400 focus:outline-none transition-colors`}
                    />
                    {profileErrors.fullName && (
                      <p className="mt-1 text-[11px] font-mono text-black">▲ {profileErrors.fullName}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="prof-email" className={LABEL_CLASS}>EMAIL ADDRESS</label>
                    <input
                      id="prof-email"
                      type="email"
                      readOnly
                      placeholder="Enter your email address"
                      value={user?.email || ''}
                      className="w-full h-10 md:h-11 px-3.5 border border-gray-200 bg-gray-50 text-sm font-medium text-gray-500 focus:outline-none cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 md:gap-4">
                  <div>
                    <label htmlFor="prof-phone" className={LABEL_CLASS}>PHONE NUMBER</label>
                    <div className={`flex items-center h-10 md:h-11 border ${profileErrors.phone ? 'border-black' : 'border-gray-300 focus-within:border-black'} bg-white transition-colors`}>
                      <span className="border-r border-gray-200 px-3 h-full flex items-center text-xs font-mono font-bold text-gray-500 select-none">
                        +91
                      </span>
                      <input
                        id="prof-phone"
                        type="tel"
                        inputMode="numeric"
                        placeholder="10-digit mobile number"
                        value={profileForm.phone}
                        onChange={(e) => {
                          const { value, warning } = maskPhoneInput(e.target.value);
                          setProfileForm({ ...profileForm, phone: value });
                          setProfileErrors((p) => ({ ...p, phone: warning }));
                        }}
                        onBlur={() => {
                          const err = validatePhone(profileForm.phone, { required: false });
                          setProfileErrors((p) => ({ ...p, phone: err }));
                        }}
                        className="w-full h-full px-3 bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none"
                      />
                    </div>
                    {profileErrors.phone && (
                      <p className="mt-1 text-[11px] font-mono text-black">▲ {profileErrors.phone}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="prof-pin" className={LABEL_CLASS}>PIN CODE</label>
                    <input
                      id="prof-pin"
                      type="text"
                      inputMode="numeric"
                      placeholder="6-digit PIN code"
                      value={profileForm.pinCode}
                      onChange={(e) => {
                        const { value, warning } = maskPinCodeInput(e.target.value);
                        setProfileForm({ ...profileForm, pinCode: value });
                        setProfileErrors((p) => ({ ...p, pinCode: warning }));
                      }}
                      onBlur={() => {
                        const err = validatePinCode(profileForm.pinCode, { required: false });
                        setProfileErrors((p) => ({ ...p, pinCode: err }));
                      }}
                      className={`w-full h-10 md:h-11 px-3.5 border ${profileErrors.pinCode ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none transition-colors`}
                    />
                    {profileErrors.pinCode && (
                      <p className="mt-1 text-[11px] font-mono text-black">▲ {profileErrors.pinCode}</p>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="prof-street" className={LABEL_CLASS}>STREET ADDRESS</label>
                  <textarea
                    id="prof-street"
                    rows={2}
                    maxLength={200}
                    placeholder="House no., building, street, area"
                    value={profileForm.street}
                    onChange={(e) => {
                      const input = e.target;
                      const cursor = input.selectionStart ?? 0;
                      const nextVal = input.value.toUpperCase();
                      setProfileForm({ ...profileForm, street: nextVal });
                      if (profileErrors.street) setProfileErrors((p) => ({ ...p, street: '' }));
                      requestAnimationFrame(() => {
                        if (document.activeElement === input) {
                          input.setSelectionRange(cursor, cursor);
                        }
                      });
                    }}
                    onBlur={() => {
                      const err = validateStreet(profileForm.street, { required: false });
                      setProfileErrors((p) => ({ ...p, street: err }));
                    }}
                    className={`w-full min-h-[64px] md:min-h-0 px-3.5 py-2 md:py-2.5 border ${profileErrors.street ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium uppercase placeholder:normal-case text-black placeholder:text-gray-400 focus:outline-none resize-none transition-colors`}
                  />
                  {profileErrors.street && (
                    <p className="mt-1 text-[11px] font-mono text-black">▲ {profileErrors.street}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 md:gap-4">
                  <div>
                    <label htmlFor="prof-city" className={LABEL_CLASS}>CITY</label>
                    <input
                      id="prof-city"
                      type="text"
                      maxLength={50}
                      placeholder="Enter city"
                      value={profileForm.city}
                      onChange={(e) => {
                        const input = e.target;
                        const cursor = input.selectionStart;
                        const raw = input.value;
                        const { value, warning } = maskLettersOnlyInput(raw);
                        const nextVal = value.toUpperCase();
                        const nextCursor = Math.max(0, (cursor ?? 0) - (raw.length - nextVal.length));
                        setProfileForm({ ...profileForm, city: nextVal });
                        setProfileErrors((p) => ({ ...p, city: warning }));
                        requestAnimationFrame(() => {
                          if (document.activeElement === input) {
                            input.setSelectionRange(nextCursor, nextCursor);
                          }
                        });
                      }}
                      onBlur={() => {
                        const err = validateCityOrState(profileForm.city, 'City', { required: false });
                        setProfileErrors((p) => ({ ...p, city: err }));
                      }}
                      className={`w-full h-10 md:h-11 px-3.5 border ${profileErrors.city ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium uppercase placeholder:normal-case text-black placeholder:text-gray-400 focus:outline-none transition-colors`}
                    />
                    {profileErrors.city && (
                      <p className="mt-1 text-[11px] font-mono text-black">▲ {profileErrors.city}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="prof-state" className={LABEL_CLASS}>STATE</label>
                    <input
                      id="prof-state"
                      type="text"
                      maxLength={50}
                      placeholder="Enter state"
                      value={profileForm.state}
                      onChange={(e) => {
                        const input = e.target;
                        const cursor = input.selectionStart;
                        const raw = input.value;
                        const { value, warning } = maskLettersOnlyInput(raw);
                        const nextVal = value.toUpperCase();
                        const nextCursor = Math.max(0, (cursor ?? 0) - (raw.length - nextVal.length));
                        setProfileForm({ ...profileForm, state: nextVal });
                        setProfileErrors((p) => ({ ...p, state: warning }));
                        requestAnimationFrame(() => {
                          if (document.activeElement === input) {
                            input.setSelectionRange(nextCursor, nextCursor);
                          }
                        });
                      }}
                      onBlur={() => {
                        const err = validateCityOrState(profileForm.state, 'State', { required: false });
                        setProfileErrors((p) => ({ ...p, state: err }));
                      }}
                      className={`w-full h-10 md:h-11 px-3.5 border ${profileErrors.state ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium uppercase placeholder:normal-case text-black placeholder:text-gray-400 focus:outline-none transition-colors`}
                    />
                    {profileErrors.state && (
                      <p className="mt-1 text-[11px] font-mono text-black">▲ {profileErrors.state}</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-auto pt-6 md:pt-8">
              <button
                type="submit"
                disabled={profileSaving}
                className="w-full h-10 md:h-11 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center disabled:opacity-50"
              >
                {profileSaving ? 'SAVING...' : 'SAVE CHANGES'}
              </button>
            </div>
          </form>

          {/* RIGHT COLUMN: PASSWORD & SECURITY */}
          <form noValidate onSubmit={handleUpdatePassword} className="flex flex-col justify-between h-full">
            <div>
              <div className="pb-2.5 md:pb-3 mb-4 md:mb-6 border-b border-black flex items-center justify-between gap-4">
                <h2 className="text-sm font-black uppercase tracking-normal text-black">
                  SECURITY
                </h2>
                {passwordStatus.text && (
                  <span className="text-xs font-mono text-black">
                    {passwordStatus.type === 'error' ? `▲ ${passwordStatus.text}` : passwordStatus.text}
                  </span>
                )}
              </div>

              <div className="space-y-3.5 md:space-y-4">
                <div>
                  <label htmlFor="sec-current" className={LABEL_CLASS}>CURRENT PASSWORD</label>
                  <input
                    id="sec-current"
                    type="password"
                    placeholder="Enter current password"
                    value={passwordForm.currentPassword}
                    onChange={(e) => {
                      setPasswordForm({ ...passwordForm, currentPassword: e.target.value });
                      if (passwordErrors.currentPassword) setPasswordErrors((p) => ({ ...p, currentPassword: '' }));
                    }}
                    onBlur={() => {
                      setPasswordErrors((p) => ({
                        ...p,
                        currentPassword: passwordForm.currentPassword ? '' : 'Enter your current password.',
                      }));
                    }}
                    className={`w-full h-10 md:h-11 px-3.5 border ${passwordErrors.currentPassword ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none transition-colors`}
                  />
                  {passwordErrors.currentPassword && (
                    <p className="mt-1 text-[11px] font-mono text-black">▲ {passwordErrors.currentPassword}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="sec-new" className={LABEL_CLASS}>NEW PASSWORD</label>
                  <input
                    id="sec-new"
                    type="password"
                    placeholder="Minimum 6 characters"
                    value={passwordForm.newPassword}
                    onChange={(e) => {
                      setPasswordForm({ ...passwordForm, newPassword: e.target.value });
                      if (passwordErrors.newPassword) setPasswordErrors((p) => ({ ...p, newPassword: '' }));
                    }}
                    onBlur={() => {
                      const err = validatePassword(passwordForm.newPassword);
                      setPasswordErrors((p) => ({ ...p, newPassword: err }));
                    }}
                    className={`w-full h-10 md:h-11 px-3.5 border ${passwordErrors.newPassword ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none transition-colors`}
                  />
                  {passwordErrors.newPassword && (
                    <p className="mt-1 text-[11px] font-mono text-black">▲ {passwordErrors.newPassword}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="sec-confirm" className={LABEL_CLASS}>CONFIRM NEW PASSWORD</label>
                  <input
                    id="sec-confirm"
                    type="password"
                    placeholder="Re-enter new password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => {
                      setPasswordForm({ ...passwordForm, confirmPassword: e.target.value });
                      if (passwordErrors.confirmPassword) setPasswordErrors((p) => ({ ...p, confirmPassword: '' }));
                    }}
                    onBlur={() => {
                      const err =
                        passwordForm.confirmPassword &&
                        passwordForm.newPassword !== passwordForm.confirmPassword
                          ? 'New passwords do not match.'
                          : '';
                      setPasswordErrors((p) => ({ ...p, confirmPassword: err }));
                    }}
                    className={`w-full h-10 md:h-11 px-3.5 border ${passwordErrors.confirmPassword ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none transition-colors`}
                  />
                  {passwordErrors.confirmPassword && (
                    <p className="mt-1 text-[11px] font-mono text-black">▲ {passwordErrors.confirmPassword}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-auto pt-6 md:pt-8">
              <button
                type="submit"
                disabled={passwordSaving}
                className="w-full h-10 md:h-11 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center disabled:opacity-50"
              >
                {passwordSaving ? 'UPDATING...' : 'UPDATE PASSWORD'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
