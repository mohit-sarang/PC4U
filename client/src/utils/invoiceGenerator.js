const CANONICAL_SLOTS = ['processor', 'motherboard', 'ram', 'storage', 'gpu', 'psu', 'case', 'cooling'];

const SLOT_LABELS = {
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

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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

function getOrderSlotPart(items, canonicalKey) {
  if (!items) return null;
  const aliases = SLOT_ALIASES[canonicalKey] || [canonicalKey];
  if (Array.isArray(items)) {
    const lower = aliases.map((a) => a.toLowerCase());
    return items.find((it) => lower.includes(String(it?.category || it?.slot || it?.type || '').toLowerCase())) || null;
  }
  for (const key of aliases) {
    if (items[key]) return items[key];
  }
  return null;
}

export function downloadOrderInvoice(order) {
  if (!order) return;

  const orderId = escapeHtml(order.orderId || order._id || 'ORDER');
  const formattedDate = escapeHtml(formatDate(order.createdAt));
  const paymentLabel = escapeHtml(formatPaymentMethod(order.paymentMethod));
  const statusLabel = escapeHtml(String(order.status || 'PLACED').toUpperCase());

  const subtotal =
    typeof order.subtotal === 'number'
      ? order.subtotal
      : typeof order.totalPrice === 'number'
        ? order.totalPrice
        : 0;
  const totalPaid = typeof order.totalPrice === 'number' ? order.totalPrice : subtotal;
  const gst = Math.round(totalPaid - totalPaid / 1.18);

  const rawMethod = String(order.paymentMethod || '').trim().toLowerCase();
  const isCod = rawMethod === 'cod' || rawMethod === 'cash on delivery';
  const totalLabel = isCod ? 'TOTAL DUE' : 'TOTAL PAID';

  const shipping = order.shipping || {};
  const shipName = escapeHtml(String(shipping.fullName || '—').toUpperCase());
  const shipStreet = escapeHtml(String(shipping.street || '').toUpperCase());
  const shipCityStatePin = escapeHtml(
    [shipping.city, shipping.state].filter(Boolean).join(', ').toUpperCase() +
    (shipping.pinCode ? ` - ${shipping.pinCode}` : '')
  );
  const shipPhone = shipping.phone ? `+91 ${escapeHtml(shipping.phone)}` : '';
  const shipEmail = shipping.email ? escapeHtml(shipping.email) : '';

  const rowsHtml = CANONICAL_SLOTS.map((slotId) => {
    const part = getOrderSlotPart(order.items, slotId);
    if (!part) return '';
    const label = SLOT_LABELS[slotId];
    const partName = escapeHtml(
      `${part.brand ? `${part.brand} ` : ''}${part.name}`.toUpperCase()
    );
    const price = `₹${Number(part.price || 0).toLocaleString('en-IN')}`;
    return `
      <tr>
        <td class="slot">${label}</td>
        <td class="comp">${partName}</td>
        <td class="amt">${price}</td>
      </tr>
    `;
  }).join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>PC4U-INVOICE-${orderId}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #000000;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page {
      width: 100%;
      min-height: 255mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding-bottom: 14px;
      border-bottom: 2px solid #000000;
    }
    .brand {
      font-size: 36px;
      font-weight: 900;
      letter-spacing: -0.04em;
      line-height: 1;
    }
    .meta {
      text-align: right;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px;
      font-weight: 700;
      line-height: 1.5;
      text-transform: uppercase;
    }
    .details {
      display: grid;
      grid-template-columns: 1.3fr 1fr;
      gap: 24px;
      padding: 18px 0 0 0;
      margin-bottom: 24px;
    }
    .section-label {
      font-size: 10px;
      font-weight: 800;
      color: #6b7280;
      text-transform: uppercase;
      margin-bottom: 6px;
    }
    .ship-name {
      font-size: 12px;
      font-weight: 900;
      text-transform: uppercase;
      margin-bottom: 4px;
    }
    .ship-line {
      font-size: 11px;
      line-height: 1.55;
      color: #111111;
    }
    .order-kv {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      line-height: 1.7;
    }
    .order-kv .k { color: #6b7280; font-weight: 700; text-transform: uppercase; }
    .order-kv .v { font-weight: 800; text-transform: uppercase; }
    table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #000000;
    }
    thead th {
      background: #ffffff;
      border-bottom: 1px solid #000000;
      padding: 10px 12px;
      font-size: 10px;
      font-weight: 900;
      text-transform: uppercase;
      text-align: left;
    }
    thead th.amt { text-align: right; }
    tbody td {
      padding: 10px 12px;
      border-bottom: 1px solid #e5e7eb;
      font-size: 11px;
      vertical-align: middle;
    }
    tbody tr:last-child td { border-bottom: none; }
    td.slot {
      width: 130px;
      font-size: 10px;
      font-weight: 800;
      color: #6b7280;
      text-transform: uppercase;
    }
    td.comp {
      font-weight: 700;
      text-transform: uppercase;
    }
    td.amt {
      width: 120px;
      text-align: right;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
    .totals-wrap {
      display: flex;
      justify-content: flex-end;
      margin-top: 18px;
    }
    .totals {
      width: 260px;
      border: 1px solid #000000;
      padding: 12px 14px;
    }
    .tot-row {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      line-height: 1.8;
    }
    .tot-row .k { color: #6b7280; font-weight: 700; text-transform: uppercase; }
    .tot-row .v { font-weight: 800; font-variant-numeric: tabular-nums; }
    .tot-final {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid #000000;
      display: flex;
      justify-content: space-between;
      font-size: 13px;
      font-weight: 900;
      text-transform: uppercase;
      font-variant-numeric: tabular-nums;
    }
    .footer {
      margin-top: 28px;
      padding-top: 12px;
      border-top: 1px solid #d1d5db;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 9px;
      color: #6b7280;
      text-transform: uppercase;
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="page">
    <div>
      <div class="header">
        <div class="brand">PC4U.</div>
        <div class="meta">
          <div>TAX INVOICE</div>
          <div>ORDER #${orderId}</div>
          <div>DATE: ${formattedDate}</div>
        </div>
      </div>

      <div class="details">
        <div>
          <div class="section-label">BILLED &amp; SHIPPED TO</div>
          <div class="ship-name">${shipName}</div>
          ${shipStreet ? `<div class="ship-line">${shipStreet}</div>` : ''}
          ${shipCityStatePin ? `<div class="ship-line">${shipCityStatePin}</div>` : ''}
          ${shipPhone ? `<div class="ship-line">${shipPhone}</div>` : ''}
          ${shipEmail ? `<div class="ship-line">${shipEmail}</div>` : ''}
        </div>
        <div>
          <div class="section-label">ORDER DETAILS</div>
          <div class="order-kv"><span class="k">PAYMENT</span><span class="v">${paymentLabel}</span></div>
          <div class="order-kv"><span class="k">STATUS</span><span class="v">${statusLabel}</span></div>
          <div class="order-kv"><span class="k">CURRENCY</span><span class="v">INR</span></div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>SLOT</th>
            <th>COMPONENT</th>
            <th class="amt">AMOUNT</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div class="totals-wrap">
        <div class="totals">
          <div class="tot-row"><span class="k">SUBTOTAL</span><span class="v">₹${subtotal.toLocaleString('en-IN')}</span></div>
          <div class="tot-row"><span class="k">SHIPPING</span><span class="v">FREE</span></div>
          <div class="tot-row"><span class="k">GST (18% INCLUDED)</span><span class="v">₹${gst.toLocaleString('en-IN')}</span></div>
          <div class="tot-final"><span>${totalLabel}</span><span>₹${totalPaid.toLocaleString('en-IN')}</span></div>
        </div>
      </div>
    </div>

    <div class="footer">
      © ${new Date().getFullYear()} PC4U. — THIS IS A COMPUTER-GENERATED INVOICE AND DOES NOT REQUIRE A SIGNATURE.
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 500);
  };

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    cleanup();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  iframe.onload = () => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.onafterprint = cleanup;
      iframe.contentWindow.print();
    } catch {
      cleanup();
    }
  };
}
