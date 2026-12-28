import { API_URL } from '../utils/api.js';
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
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
  validateEmail,
  validatePhone,
  validatePinCode,
  validateStreet,
  validateCityOrState,
} from '../utils/validation.js';

function getOrderedItems(build) {
  if (build && Object.values(build).some(Boolean)) {
    return BUILD_SLOTS.map((slot) => ({
      slotName: slot.name,
      item: build[slot.id],
    })).filter((entry) => Boolean(entry.item));
  }
  return [];
}

function generateGuestTrackingId() {
  return `PC4U-${Math.floor(100000 + Math.random() * 900000)}`;
}

function formatPaymentMethodLabel(method) {
  const map = {
    upi: 'UPI / QR CODE',
    card: 'CREDIT / DEBIT CARD',
    netbanking: 'NET BANKING',
    cod: 'CASH ON DELIVERY',
  };
  return map[method] || String(method || 'UPI').toUpperCase();
}

const PAYMENT_METHODS = [
  { id: 'upi', label: 'UPI / QR Code', desc: 'Instant verification via GPay, PhonePe, Paytm' },
  { id: 'card', label: 'Credit / Debit Card', desc: 'Visa, Mastercard, RuPay with 3D Secure' },
  { id: 'netbanking', label: 'Net Banking', desc: 'All major Indian commercial banks supported' },
  { id: 'cod', label: 'Cash on Delivery', desc: 'Available for verified addresses' },
];

const LABEL_CLASS = 'block text-[11px] font-bold uppercase tracking-normal text-gray-500 mb-1';

export default function CheckoutPage({ build }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, token, isAuthenticated, authLoading } = useAuth();
  const { clearBuild, loadSavedBuild } = useBuild();
  const isFromPrebuilts = location.state?.from === 'prebuilts';
  const applyPreBuilt = location.state?.applyPreBuilt;
  const appliedRef = useRef(false);

  useEffect(() => {
    if (authLoading || !user || !applyPreBuilt || appliedRef.current) return;
    appliedRef.current = true;
    loadSavedBuild(applyPreBuilt);
    navigate('/checkout', { replace: true, state: null });
  }, [authLoading, user, applyPreBuilt, loadSavedBuild, navigate]);

  const [formData, setFormData] = useState(() => ({
    name: user?.name || '',
    email: user?.email || '',
    phone: normalizeInitialPhone(user?.phone || ''),
    pincode: sanitizePinCode(user?.address?.pinCode || ''),
    address: user?.address?.street || '',
    city: user?.address?.city || '',
    state: user?.address?.state || '',
    paymentMethod: 'upi',
  }));
  const [completedOrder, setCompletedOrder] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const orderedItems = getOrderedItems(build);
  const itemCount = orderedItems.length;
  const computedTotal = orderedItems.reduce((sum, entry) => sum + (entry.item?.price || 0), 0);
  const gstAmount = Math.round(computedTotal - computedTotal / 1.18);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const shipping = {
      fullName: formData.name.trim(),
      email: formData.email.trim(),
      phone: formData.phone.trim(),
      street: formData.address.trim(),
      city: formData.city.trim(),
      state: formData.state.trim(),
      pinCode: formData.pincode.trim(),
    };

    const nextErrors = {};
    const nameErr = validateFullName(shipping.fullName);
    if (nameErr) nextErrors.fullName = nameErr;

    const emailErr = validateEmail(shipping.email);
    if (emailErr) nextErrors.email = emailErr;

    const phoneErr = validatePhone(shipping.phone, { required: true });
    if (phoneErr) nextErrors.phone = phoneErr;

    const pinErr = validatePinCode(shipping.pinCode, { required: true });
    if (pinErr) nextErrors.pinCode = pinErr;

    const streetErr = validateStreet(shipping.street, { required: true });
    if (streetErr) nextErrors.street = streetErr;

    const cityErr = validateCityOrState(shipping.city, 'City', { required: true });
    if (cityErr) nextErrors.city = cityErr;

    const stateErr = validateCityOrState(shipping.state, 'State', { required: true });
    if (stateErr) nextErrors.state = stateErr;

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setFormError('Please fix the highlighted shipping fields.');
      return;
    }

    setFieldErrors({});
    setFormError('');
    setIsSubmitting(true);

    if (isAuthenticated && token) {
      try {
        const itemsMap = orderedItems.reduce((acc, { slotName, item }) => {
          const matchedSlot = BUILD_SLOTS.find((s) => s.name === slotName);
          const key = matchedSlot ? matchedSlot.id : slotName.toLowerCase();
          acc[key] = item;
          return acc;
        }, {});

        const res = await fetch(`${API_URL}/api/orders`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            items: itemsMap,
            shipping,
            paymentMethod: formData.paymentMethod,
            subtotal: computedTotal,
            gst: gstAmount,
            totalPrice: computedTotal,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (data?.errors) {
            setFieldErrors(data.errors);
          }
          throw new Error(data?.message || data?.error || 'Failed to place order.');
        }

        setCompletedOrder({
          orderId: data.orderId || generateGuestTrackingId(),
          paymentMethod: data.paymentMethod || formData.paymentMethod,
          totalPrice: typeof data.totalPrice === 'number' ? data.totalPrice : computedTotal,
          shipping: data.shipping || shipping,
          createdAt: data.createdAt || new Date().toISOString(),
        });
        clearBuild();
        setIsSubmitting(false);
        return;
      } catch (err) {
        setFormError(err?.message || 'Failed to place order.');
        setIsSubmitting(false);
        return;
      }
    }

    setCompletedOrder({
      orderId: generateGuestTrackingId(),
      paymentMethod: formData.paymentMethod,
      totalPrice: computedTotal,
      shipping,
      createdAt: new Date().toISOString(),
    });
    clearBuild();
    setIsSubmitting(false);
  };

  return (
    <main className="w-full px-4 sm:px-8 lg:px-12 md:h-[calc(100vh-64px)] md:overflow-hidden flex flex-col pt-5 pb-6 text-black bg-white">
      {/* COMPACT BREADCRUMB */}
      <div className="w-full flex items-center pb-3 mb-5 border-b border-gray-200 gap-3 uppercase tracking-tighter shrink-0">
        {isFromPrebuilts ? (
          <>
            <button
              onClick={() => navigate('/prebuilts')}
              className="text-xl md:text-2xl font-bold text-gray-500 hover:text-black transition-colors cursor-pointer shrink-0"
            >
              PRE-BUILTS
            </button>
            <span className="text-xl md:text-2xl text-gray-400 font-light">/</span>
            <h1 className="text-xl md:text-2xl font-bold text-black leading-none mt-[2px]">
              CHECKOUT
            </h1>
          </>
        ) : (
          <>
            <button
              onClick={() => navigate('/')}
              className="text-xl md:text-2xl font-bold text-gray-500 hover:text-black transition-colors cursor-pointer shrink-0"
            >
              BUILD SPACE
            </button>
            <span className="text-xl md:text-2xl text-gray-400 font-light">/</span>
            <button
              onClick={() => navigate('/cart')}
              className="text-xl md:text-2xl font-bold text-gray-500 hover:text-black transition-colors cursor-pointer shrink-0"
            >
              CART
            </button>
            <span className="text-xl md:text-2xl text-gray-400 font-light">/</span>
            <h1 className="text-xl md:text-2xl font-bold text-black leading-none mt-[2px]">
              CHECKOUT
            </h1>
          </>
        )}
      </div>

      {/* MAIN 2-COLUMN GRID */}
      <form
        noValidate
        onSubmit={handleSubmit}
        className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-6 items-stretch"
      >
        {/* LEFT COLUMN: TALLER SHIPPING + COMPACT 2x2 PAYMENT */}
        <div className="flex flex-col gap-5 h-full min-h-0">
          {/* SHIPPING BOX */}
          <section className="flex-1 flex flex-col border border-black bg-white min-h-0">
            <div className="px-5 py-3 border-b border-black shrink-0">
              <h2 className="text-sm font-black uppercase tracking-normal text-black">
                SHIPPING
              </h2>
            </div>

            <div className="flex-1 px-6 py-6 flex flex-col justify-between gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="checkout-name" className={LABEL_CLASS}>FULL NAME</label>
                  <input
                    id="checkout-name"
                    type="text"
                    maxLength={60}
                    placeholder="Enter your full name"
                    value={formData.name}
                    onChange={(e) => {
                      const { value, warning } = maskLettersOnlyInput(e.target.value);
                      setFormData({ ...formData, name: value });
                      setFieldErrors((p) => ({ ...p, fullName: warning }));
                    }}
                    onBlur={() => {
                      const err = validateFullName(formData.name);
                      setFieldErrors((p) => ({ ...p, fullName: err }));
                    }}
                    className={`w-full h-11 px-3.5 border ${fieldErrors.fullName ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none transition-colors`}
                  />
                  {fieldErrors.fullName && (
                    <p className="mt-0.5 text-[10px] leading-tight font-mono text-black">▲ {fieldErrors.fullName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="checkout-email" className={LABEL_CLASS}>EMAIL ADDRESS</label>
                  <input
                    id="checkout-email"
                    type="email"
                    placeholder="Enter your email address"
                    value={formData.email}
                    onChange={(e) => {
                      setFormData({ ...formData, email: e.target.value });
                      if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                    }}
                    onBlur={() => {
                      const err = validateEmail(formData.email);
                      setFieldErrors((p) => ({ ...p, email: err }));
                    }}
                    className={`w-full h-11 px-3.5 border ${fieldErrors.email ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none transition-colors`}
                  />
                  {fieldErrors.email && (
                    <p className="mt-0.5 text-[10px] leading-tight font-mono text-black">▲ {fieldErrors.email}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="checkout-phone" className={LABEL_CLASS}>PHONE NUMBER</label>
                  <div className={`flex items-center h-11 border ${fieldErrors.phone ? 'border-black' : 'border-gray-300 focus-within:border-black'} bg-white transition-colors`}>
                    <span className="border-r border-gray-200 px-3 h-full flex items-center text-xs font-mono font-bold text-gray-500 select-none">
                      +91
                    </span>
                    <input
                      id="checkout-phone"
                      type="tel"
                      inputMode="numeric"
                      placeholder="10-digit mobile number"
                      value={formData.phone}
                      onChange={(e) => {
                        const { value, warning } = maskPhoneInput(e.target.value);
                        setFormData({ ...formData, phone: value });
                        setFieldErrors((p) => ({ ...p, phone: warning }));
                      }}
                      onBlur={() => {
                        const err = validatePhone(formData.phone, { required: true });
                        setFieldErrors((p) => ({ ...p, phone: err }));
                      }}
                      className="w-full h-full px-3 bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none"
                    />
                  </div>
                  {fieldErrors.phone && (
                    <p className="mt-0.5 text-[10px] leading-tight font-mono text-black">▲ {fieldErrors.phone}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="checkout-pin" className={LABEL_CLASS}>PIN CODE</label>
                  <input
                    id="checkout-pin"
                    type="text"
                    inputMode="numeric"
                    placeholder="6-digit PIN code"
                    value={formData.pincode}
                    onChange={(e) => {
                      const { value, warning } = maskPinCodeInput(e.target.value);
                      setFormData({ ...formData, pincode: value });
                      setFieldErrors((p) => ({ ...p, pinCode: warning }));
                    }}
                    onBlur={() => {
                      const err = validatePinCode(formData.pincode, { required: true });
                      setFieldErrors((p) => ({ ...p, pinCode: err }));
                    }}
                    className={`w-full h-11 px-3.5 border ${fieldErrors.pinCode ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none transition-colors`}
                  />
                  {fieldErrors.pinCode && (
                    <p className="mt-0.5 text-[10px] leading-tight font-mono text-black">▲ {fieldErrors.pinCode}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="checkout-address" className={LABEL_CLASS}>STREET ADDRESS</label>
                <textarea
                  id="checkout-address"
                  rows={2}
                  maxLength={200}
                  placeholder="House no., building, street, area"
                  value={formData.address}
                  onChange={(e) => {
                    setFormData({ ...formData, address: e.target.value });
                    if (fieldErrors.street) setFieldErrors((p) => ({ ...p, street: '' }));
                  }}
                  onBlur={() => {
                    const err = validateStreet(formData.address, { required: true });
                    setFieldErrors((p) => ({ ...p, street: err }));
                  }}
                  className={`w-full h-20 px-3.5 py-2.5 border ${fieldErrors.street ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none resize-none transition-colors`}
                />
                {fieldErrors.street && (
                  <p className="mt-0.5 text-[10px] leading-tight font-mono text-black">▲ {fieldErrors.street}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="checkout-city" className={LABEL_CLASS}>CITY</label>
                  <input
                    id="checkout-city"
                    type="text"
                    maxLength={50}
                    placeholder="Enter city"
                    value={formData.city}
                    onChange={(e) => {
                      const { value, warning } = maskLettersOnlyInput(e.target.value);
                      setFormData({ ...formData, city: value });
                      setFieldErrors((p) => ({ ...p, city: warning }));
                    }}
                    onBlur={() => {
                      const err = validateCityOrState(formData.city, 'City', { required: true });
                      setFieldErrors((p) => ({ ...p, city: err }));
                    }}
                    className={`w-full h-11 px-3.5 border ${fieldErrors.city ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none transition-colors`}
                  />
                  {fieldErrors.city && (
                    <p className="mt-0.5 text-[10px] leading-tight font-mono text-black">▲ {fieldErrors.city}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="checkout-state" className={LABEL_CLASS}>STATE</label>
                  <input
                    id="checkout-state"
                    type="text"
                    maxLength={50}
                    placeholder="Enter state"
                    value={formData.state}
                    onChange={(e) => {
                      const { value, warning } = maskLettersOnlyInput(e.target.value);
                      setFormData({ ...formData, state: value });
                      setFieldErrors((p) => ({ ...p, state: warning }));
                    }}
                    onBlur={() => {
                      const err = validateCityOrState(formData.state, 'State', { required: true });
                      setFieldErrors((p) => ({ ...p, state: err }));
                    }}
                    className={`w-full h-11 px-3.5 border ${fieldErrors.state ? 'border-black' : 'border-gray-300 focus:border-black'} bg-white text-sm font-medium text-black placeholder:text-gray-400 focus:outline-none transition-colors`}
                  />
                  {fieldErrors.state && (
                    <p className="mt-0.5 text-[10px] leading-tight font-mono text-black">▲ {fieldErrors.state}</p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* PAYMENT BOX (COMPACT 2x2 GRID) */}
          <section className="shrink-0 border border-black bg-white">
            <div className="px-5 py-3 border-b border-black">
              <h2 className="text-sm font-black uppercase tracking-normal text-black">
                PAYMENT
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 border-collapse">
              {PAYMENT_METHODS.map((method) => {
                const isSelected = formData.paymentMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setFormData({ ...formData, paymentMethod: method.id })}
                    className={`w-full px-5 py-5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors hover:bg-gray-50 sm:odd:border-r border-gray-200 sm:[&:nth-child(-n+2)]:border-b ${isSelected ? 'bg-gray-50' : 'bg-white'
                      }`}
                  >
                    <div>
                      <span className="block text-xs md:text-sm font-bold uppercase tracking-normal text-black">
                        {method.label}
                      </span>
                      <span className="block text-xs text-gray-500 mt-0.5 leading-snug">
                        {method.desc}
                      </span>
                    </div>

                    <span className="w-4 h-4 border border-black flex items-center justify-center shrink-0 bg-white">
                      {isSelected && <span className="w-2 h-2 bg-black" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: SINGLE-LINE ORDER SUMMARY + FLUSH PLACE ORDER BUTTON */}
        <div className="flex flex-col h-full min-h-0">
          <section className="border border-black bg-white flex-1 flex flex-col justify-between min-h-0">
            <div className="px-5 py-3 border-b border-black shrink-0">
              <h2 className="text-sm font-black uppercase tracking-normal text-black tabular-nums">
                ORDER SUMMARY ({itemCount})
              </h2>
            </div>

            <div className="px-5 divide-y divide-gray-200 flex-1 flex flex-col justify-evenly min-h-0">
              {orderedItems.map(({ slotName, item }, idx) => (
                <div
                  key={item._id || item.id || idx}
                  className="py-1.5 grid grid-cols-[110px_1fr_auto] items-center gap-3"
                >
                  <span className="text-[11px] font-bold uppercase tracking-normal text-gray-400 truncate">
                    {slotName}
                  </span>
                  <span className="text-xs font-bold uppercase tracking-normal text-black truncate">
                    {item.brand} {item.name}
                  </span>
                  <span className="text-xs font-bold tabular-nums text-black text-right whitespace-nowrap">
                    ₹{item.price?.toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>

            <div className="px-5 py-3.5 border-t border-black shrink-0">
              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-gray-500 uppercase tabular-nums">
                  <span>SUBTOTAL</span>
                  <span>₹{computedTotal.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-gray-500 uppercase">
                  <span>SHIPPING</span>
                  <span className="text-black font-bold">FREE</span>
                </div>
                <div className="flex justify-between text-gray-500 uppercase tabular-nums">
                  <span>GST (18% INCLUDED)</span>
                  <span>₹{gstAmount.toLocaleString('en-IN')}</span>
                </div>
              </div>

              <div className="pt-2.5 mt-2.5 border-t border-gray-200 flex items-baseline justify-between tabular-nums">
                <span className="text-sm font-black uppercase tracking-normal text-black">
                  TOTAL
                </span>
                <span className="text-2xl font-black tabular-nums text-black">
                  ₹{computedTotal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </section>

          {formError && (
            <p className="mt-3 text-xs font-mono text-black tracking-normal">
              ▲ {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-4 shrink-0 w-full h-12 bg-black text-white border border-black text-sm font-black uppercase tracking-normal hover:bg-gray-900 transition-colors cursor-pointer flex items-center justify-center tabular-nums disabled:opacity-50"
          >
            {isSubmitting
              ? formData.paymentMethod === 'cod'
                ? 'PLACING ORDER...'
                : 'PROCESSING PAYMENT...'
              : `PLACE ORDER — ₹${computedTotal.toLocaleString('en-IN')}`}
          </button>
        </div>
      </form>

      {/* ORDER CONFIRMATION MODAL */}
      {completedOrder && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-black tracking-normal">
            {/* HEADER BAR */}
            <div className="px-6 py-4 border-b border-black flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-normal text-black">
                ORDER CONFIRMED
              </h2>
              <span className="w-6 h-6 border border-black flex items-center justify-center text-black">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="square"
                  strokeLinejoin="miter"
                  className="w-3.5 h-3.5"
                  aria-hidden="true"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
            </div>

            {/* MODAL BODY */}
            <div className="p-6">
              <p className="text-sm font-bold text-black">
                {completedOrder.paymentMethod === 'cod'
                  ? 'Your order has been placed.'
                  : 'Payment complete. Your order has been placed.'}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                A copy has been saved to your Order History.
              </p>

              {/* ORDER DETAILS HAIRLINE LIST */}
              <div className="mt-5 border-t border-b border-gray-200 divide-y divide-gray-200">
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-[11px] font-bold uppercase text-gray-400">
                    ORDER ID
                  </span>
                  <span className="text-xs font-mono font-bold uppercase text-black">
                    #{completedOrder.orderId}
                  </span>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-[11px] font-bold uppercase text-gray-400">
                    PAYMENT
                  </span>
                  <span className="text-xs font-bold uppercase text-black">
                    {formatPaymentMethodLabel(completedOrder.paymentMethod)}
                  </span>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-[11px] font-bold uppercase text-gray-400 shrink-0">
                    DELIVER TO
                  </span>
                  <span className="text-xs font-bold uppercase text-black truncate">
                    {completedOrder.shipping.city}, {completedOrder.shipping.state}
                  </span>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-[11px] font-bold uppercase text-gray-400">
                    TOTAL
                  </span>
                  <span className="text-sm font-black tabular-nums text-black">
                    ₹{completedOrder.totalPrice.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* ACTION BUTTONS */}
              <div className="grid grid-cols-2 gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => {
                    setCompletedOrder(null);
                    navigate('/profile?tab=orders');
                  }}
                  className="h-11 w-full px-3 bg-white text-black border border-black text-xs font-black uppercase tracking-normal whitespace-nowrap hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center"
                >
                  VIEW ORDERS
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCompletedOrder(null);
                    navigate('/');
                  }}
                  className="h-11 w-full px-3 bg-white text-black border border-black text-xs font-black uppercase tracking-normal whitespace-nowrap hover:bg-black hover:text-white transition-colors cursor-pointer flex items-center justify-center"
                >
                  NEW BUILD
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
