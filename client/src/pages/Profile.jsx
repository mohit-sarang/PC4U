import { useState, useEffect } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { BUILD_SLOTS } from '../data/constants.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useBuild } from '../context/BuildContext.jsx';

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
const INPUT_CLASS =
  'w-full h-11 px-3.5 border border-gray-300 focus:border-black bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none transition-colors';

export default function Profile({ setBuild }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, token, isAuthenticated, logout, updateUser } = useAuth();
  const { activeSavedBuildId, setActiveSavedBuildId, loadSavedBuild } = useBuild();

  const rawTab = searchParams.get('tab');
  const activeTab = rawTab === 'builds' || rawTab === 'orders' ? rawTab : 'settings';

  const [savedBuilds, setSavedBuilds] = useState([]);
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Account Settings state
  const [profileForm, setProfileForm] = useState(() => ({
    name: user?.name || '',
    phone: user?.phone || '',
    street: user?.address?.street || '',
    city: user?.address?.city || '',
    state: user?.address?.state || '',
    pinCode: user?.address?.pinCode || '',
  }));
  const [profileStatus, setProfileStatus] = useState({ type: '', text: '' });
  const [profileSaving, setProfileSaving] = useState(false);

  // Password state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordStatus, setPasswordStatus] = useState({ type: '', text: '' });
  const [passwordSaving, setPasswordSaving] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !token) return;
    let isMounted = true;

    const headers = { Authorization: `Bearer ${token}` };

    Promise.all([
      fetch('http://localhost:5000/api/builds/saved', { headers }).then((r) => (r.ok ? r.json() : [])),
      fetch('http://localhost:5000/api/orders/my', { headers }).then((r) => (r.ok ? r.json() : [])),
      fetch('http://localhost:5000/api/users/profile', { headers }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([buildsData, ordersData, userData]) => {
        if (!isMounted) return;
        if (Array.isArray(buildsData)) setSavedBuilds(buildsData);
        if (Array.isArray(ordersData)) setOrders(ordersData);
        if (userData && userData.email) {
          updateUser(userData);
          setProfileForm({
            name: userData.name || '',
            phone: userData.phone || '',
            street: userData.address?.street || '',
            city: userData.address?.city || '',
            state: userData.address?.state || '',
            pinCode: userData.address?.pinCode || '',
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
    setSearchParams({ tab });
  };

  const handleSignOut = () => {
    logout();
    navigate('/');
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

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileStatus({ type: '', text: '' });

    try {
      const res = await fetch('http://localhost:5000/api/users/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: profileForm.name,
          phone: profileForm.phone,
          address: {
            street: profileForm.street,
            city: profileForm.city,
            state: profileForm.state,
            pinCode: profileForm.pinCode,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to update profile.');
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

    if (passwordForm.newPassword.length < 6) {
      setPasswordStatus({ type: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordStatus({ type: 'error', text: 'New passwords do not match.' });
      return;
    }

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
        throw new Error(data?.error || 'Failed to update password.');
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
    <main className="w-full px-8 lg:px-12 mt-8 pb-16 bg-white text-black">
      {/* HEADER */}
      <header className="pb-5 border-b border-black flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-black uppercase tracking-normal text-black">
            PROFILE
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            {user?.name} • {user?.email}
          </p>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="self-start sm:self-auto h-10 px-5 border border-black bg-white text-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer"
        >
          SIGN OUT
        </button>
      </header>

      {/* HORIZONTAL TAB STRIP */}
      <nav className="border-b border-gray-200 flex items-center gap-8 mb-8 overflow-x-auto">
        <button
          type="button"
          onClick={() => handleTabChange('settings')}
          className={
            activeTab === 'settings'
              ? 'py-3.5 text-sm font-black uppercase tracking-normal text-black border-b-2 border-black -mb-[1px] whitespace-nowrap cursor-pointer'
              : 'py-3.5 text-sm font-bold uppercase tracking-normal text-gray-400 hover:text-black transition-colors whitespace-nowrap cursor-pointer'
          }
        >
          ACCOUNT SETTINGS
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('builds')}
          className={
            activeTab === 'builds'
              ? 'py-3.5 text-sm font-black uppercase tracking-normal text-black border-b-2 border-black -mb-[1px] whitespace-nowrap cursor-pointer'
              : 'py-3.5 text-sm font-bold uppercase tracking-normal text-gray-400 hover:text-black transition-colors whitespace-nowrap cursor-pointer'
          }
        >
          SAVED BUILDS ({savedBuilds.length})
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('orders')}
          className={
            activeTab === 'orders'
              ? 'py-3.5 text-sm font-black uppercase tracking-normal text-black border-b-2 border-black -mb-[1px] whitespace-nowrap cursor-pointer'
              : 'py-3.5 text-sm font-bold uppercase tracking-normal text-gray-400 hover:text-black transition-colors whitespace-nowrap cursor-pointer'
          }
        >
          ORDER HISTORY ({orders.length})
        </button>
      </nav>

      {/* TAB 1: SAVED BUILDS */}
      {activeTab === 'builds' && (
        isLoading ? (
          <div className="border border-black p-12 text-center font-mono text-xs text-gray-500 uppercase">
            LOADING SAVED BUILDS...
          </div>
        ) : savedBuilds.length === 0 ? (
          <div className="border border-black p-12 text-center bg-white">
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
          <div className="space-y-6">
            {savedBuilds.map((saved) => {
              const id = String(saved._id || saved.id);
              const isConfirming = confirmDeleteId === id;

              return (
                <article key={id} className="border border-black bg-white">
                  <div className="px-6 py-4 border-b border-black flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-black uppercase tracking-normal text-black">
                        {saved.name}
                      </h2>
                      <p className="text-xs font-mono text-gray-500 mt-0.5 tabular-nums">
                        Saved {formatDate(saved.createdAt)} • {saved.estimatedWattage || 0} W
                      </p>
                    </div>
                    <span className="text-xl font-black tabular-nums text-black">
                      ₹{(saved.totalPrice || 0).toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="px-6 py-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
                    {BUILD_SLOTS.map((slot) => {
                      const part = saved.components?.[slot.id];
                      return (
                        <div key={slot.id} className="min-w-0">
                          <span className="block text-[11px] font-bold uppercase text-gray-400">
                            {slot.name}
                          </span>
                          <span className="block text-xs font-bold uppercase text-black mt-0.5 truncate">
                            {part ? `${part.brand} ${part.name}` : '—'}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="px-6 py-3.5 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleLoadInBuildSpace(saved)}
                        className="h-10 px-4 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer"
                      >
                        LOAD IN BUILD SPACE
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenInCart(saved)}
                        className="h-10 px-4 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer"
                      >
                        OPEN IN CART
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDeleteBuild(id)}
                            className="h-10 px-4 bg-black text-white border border-black text-xs font-black uppercase tracking-normal hover:bg-gray-900 transition-colors cursor-pointer"
                          >
                            CONFIRM DELETE?
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-xs font-bold uppercase tracking-normal text-gray-500 hover:text-black cursor-pointer"
                          >
                            CANCEL
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(id)}
                          className="h-10 px-4 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer"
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
          <div className="border border-black p-12 text-center font-mono text-xs text-gray-500 uppercase">
            LOADING ORDER HISTORY...
          </div>
        ) : orders.length === 0 ? (
          <div className="border border-black p-12 text-center bg-white">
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
          <div className="space-y-6">
            {orders.map((order) => (
              <article key={order._id || order.orderId} className="border border-black bg-white">
                <div className="px-6 py-4 border-b border-black flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm md:text-base font-black uppercase font-mono text-black">
                      ORDER #{order.orderId}
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {formatDate(order.createdAt)} • {formatPaymentMethod(order.paymentMethod)}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="px-2.5 py-1 border border-black text-[11px] font-black uppercase tracking-normal text-black">
                      {order.status || 'PLACED'}
                    </span>
                    <span className="text-xl font-black tabular-nums text-black">
                      ₹{(order.totalPrice || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="px-6 divide-y divide-gray-200">
                  {BUILD_SLOTS.map((slot) => {
                    const part = order.items?.[slot.id];
                    if (!part) return null;
                    return (
                      <div
                        key={slot.id}
                        className="py-2.5 grid grid-cols-[120px_1fr_auto] gap-4 items-center"
                      >
                        <span className="text-[11px] font-bold uppercase text-gray-400">
                          {slot.name}
                        </span>
                        <span className="text-xs font-bold uppercase text-black truncate">
                          {part.brand} {part.name}
                        </span>
                        <span className="text-xs font-bold tabular-nums text-black text-right">
                          ₹{(part.price || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="px-6 py-3.5 border-t border-gray-200 bg-[#FAFAFA] flex flex-wrap items-center justify-between gap-4 text-xs text-gray-500">
                  <span>
                    Ship to: {order.shipping?.fullName}, {order.shipping?.street}, {order.shipping?.city}, {order.shipping?.state} - {order.shipping?.pinCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleLoadInBuildSpace(order.items)}
                    className="font-bold uppercase text-black hover:underline cursor-pointer"
                  >
                    LOAD PARTS
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {/* TAB 3: ACCOUNT SETTINGS */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-6 items-start">
          {/* LEFT BOX: PROFILE & SHIPPING ADDRESS */}
          <section className="border border-black bg-white">
            <div className="px-6 py-4 border-b border-black">
              <h2 className="text-sm font-black uppercase tracking-normal text-black">
                PROFILE DETAILS
              </h2>
            </div>

            <form onSubmit={handleSaveProfile} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prof-name" className={LABEL_CLASS}>FULL NAME</label>
                  <input
                    id="prof-name"
                    type="text"
                    required
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="prof-email" className={LABEL_CLASS}>EMAIL ADDRESS</label>
                  <input
                    id="prof-email"
                    type="email"
                    readOnly
                    value={user?.email || ''}
                    className="w-full h-11 px-3.5 border border-gray-200 bg-gray-50 text-sm font-medium text-gray-500 focus:outline-none cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prof-phone" className={LABEL_CLASS}>PHONE NUMBER</label>
                  <input
                    id="prof-phone"
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="prof-pin" className={LABEL_CLASS}>PIN CODE</label>
                  <input
                    id="prof-pin"
                    type="text"
                    placeholder="110001"
                    value={profileForm.pinCode}
                    onChange={(e) => setProfileForm({ ...profileForm, pinCode: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="prof-street" className={LABEL_CLASS}>STREET ADDRESS</label>
                <textarea
                  id="prof-street"
                  rows={2}
                  placeholder="House / Flat No., Street, Locality"
                  value={profileForm.street}
                  onChange={(e) => setProfileForm({ ...profileForm, street: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-gray-300 focus:border-black bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none resize-none transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prof-city" className={LABEL_CLASS}>CITY</label>
                  <input
                    id="prof-city"
                    type="text"
                    placeholder="New Delhi"
                    value={profileForm.city}
                    onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="prof-state" className={LABEL_CLASS}>STATE</label>
                  <input
                    id="prof-state"
                    type="text"
                    placeholder="Delhi"
                    value={profileForm.state}
                    onChange={(e) => setProfileForm({ ...profileForm, state: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-4">
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="h-11 px-6 bg-black text-white border border-black text-xs font-black uppercase tracking-normal hover:bg-gray-900 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {profileSaving ? 'SAVING...' : 'SAVE CHANGES'}
                </button>
                {profileStatus.text && (
                  <span className="text-xs font-mono text-black">
                    {profileStatus.type === 'error' ? `▲ ${profileStatus.text}` : profileStatus.text}
                  </span>
                )}
              </div>
            </form>
          </section>

          {/* RIGHT BOX: PASSWORD & SECURITY */}
          <section className="border border-black bg-white">
            <div className="px-6 py-4 border-b border-black">
              <h2 className="text-sm font-black uppercase tracking-normal text-black">
                SECURITY
              </h2>
            </div>

            <form onSubmit={handleUpdatePassword} className="p-6 space-y-4">
              <div>
                <label htmlFor="sec-current" className={LABEL_CLASS}>CURRENT PASSWORD</label>
                <input
                  id="sec-current"
                  type="password"
                  required
                  value={passwordForm.currentPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="sec-new" className={LABEL_CLASS}>NEW PASSWORD</label>
                <input
                  id="sec-new"
                  type="password"
                  required
                  minLength={6}
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="sec-confirm" className={LABEL_CLASS}>CONFIRM NEW PASSWORD</label>
                <input
                  id="sec-confirm"
                  type="password"
                  required
                  minLength={6}
                  value={passwordForm.confirmPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>

              {passwordStatus.text && (
                <p className="text-xs font-mono text-black">
                  {passwordStatus.type === 'error' ? `▲ ${passwordStatus.text}` : passwordStatus.text}
                </p>
              )}

              <button
                type="submit"
                disabled={passwordSaving}
                className="w-full h-11 bg-white text-black border border-black text-xs font-black uppercase tracking-normal hover:bg-black hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                {passwordSaving ? 'UPDATING...' : 'UPDATE PASSWORD'}
              </button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
