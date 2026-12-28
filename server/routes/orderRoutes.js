const express = require('express');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const {
  CPU,
  Motherboard,
  RAM,
  Storage,
  GPU,
  PSU,
  Cooler,
  Case,
} = require('../models/Component');
const auth = require('../middleware/auth');
const {
  validateFullName,
  validateEmail,
  validatePhone,
  validatePinCode,
  validateStreet,
  validateCityOrState,
} = require('../utils/validators');

const router = express.Router();

const ALLOWED_PAYMENT_METHODS = new Set(['upi', 'card', 'netbanking', 'cod']);

const SLOT_MODEL_MAP = {
  cpu: CPU,
  processor: CPU,
  mobo: Motherboard,
  motherboard: Motherboard,
  ram: RAM,
  memory: RAM,
  storage: Storage,
  ssd: Storage,
  gpu: GPU,
  graphicscard: GPU,
  psu: PSU,
  powersupply: PSU,
  power_supply: PSU,
  case: Case,
  cabinet: Case,
  cooler: Cooler,
  cooling: Cooler,
};

const ALL_COMPONENT_MODELS = [CPU, Motherboard, RAM, Storage, GPU, PSU, Cooler, Case];

function generateOrderId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `PC4U-${code}`;
}

async function findComponentById(id, slotHint) {
  const model = SLOT_MODEL_MAP[String(slotHint || '').toLowerCase()];
  if (model) {
    const doc = await model.findById(id).lean();
    if (doc) return doc;
  }
  for (const CandidateModel of ALL_COMPONENT_MODELS) {
    const doc = await CandidateModel.findById(id).lean();
    if (doc) return doc;
  }
  return null;
}

router.post('/', auth, async (req, res) => {
  try {
    if (!req.user || !(req.user._id || req.user.id)) {
      return res.status(401).json({ message: 'Authentication required.', error: 'Authentication required.' });
    }

    const reqUserId = String(req.user._id || req.user.id);
    const body = req.body || {};
    const rawItems = body.items ?? body.components;
    const rawShipping = body.shipping || {};
    const rawPaymentMethod = body.paymentMethod;

    if (typeof rawPaymentMethod !== 'string' || !ALLOWED_PAYMENT_METHODS.has(rawPaymentMethod.trim().toLowerCase())) {
      return res.status(400).json({
        message: 'Invalid payment method.',
        error: 'Invalid payment method.',
      });
    }
    const paymentMethod = rawPaymentMethod.trim().toLowerCase();

    const shippingFields = ['fullName', 'email', 'phone', 'street', 'city', 'state', 'pinCode'];
    for (const field of shippingFields) {
      if (typeof rawShipping[field] !== 'string') {
        return res.status(400).json({
          message: 'Invalid shipping field format.',
          error: 'Invalid shipping field format.',
        });
      }
    }

    const cleanShipping = {
      fullName: rawShipping.fullName.trim(),
      email: rawShipping.email.trim().toLowerCase(),
      phone: rawShipping.phone.trim(),
      street: rawShipping.street.trim(),
      city: rawShipping.city.trim(),
      state: rawShipping.state.trim(),
      pinCode: rawShipping.pinCode.trim(),
    };

    const errors = {};
    const nameErr = validateFullName(cleanShipping.fullName);
    if (nameErr) errors.fullName = nameErr;

    const emailErr = validateEmail(cleanShipping.email);
    if (emailErr) errors.email = emailErr;

    const phoneErr = validatePhone(cleanShipping.phone, { required: true });
    if (phoneErr) errors.phone = phoneErr;

    const streetErr = validateStreet(cleanShipping.street, { required: true });
    if (streetErr) errors.street = streetErr;

    const cityErr = validateCityOrState(cleanShipping.city, 'City', { required: true });
    if (cityErr) errors.city = cityErr;

    const stateErr = validateCityOrState(cleanShipping.state, 'State', { required: true });
    if (stateErr) errors.state = stateErr;

    const pinErr = validatePinCode(cleanShipping.pinCode, { required: true });
    if (pinErr) errors.pinCode = pinErr;

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        message: 'Please fix the highlighted fields.',
        error: 'Please fix the highlighted fields.',
        errors,
      });
    }

    if (!rawItems || typeof rawItems !== 'object') {
      return res.status(400).json({ message: 'Order items are required.', error: 'Order items are required.' });
    }

    const itemEntries = Array.isArray(rawItems)
      ? rawItems.map((it, idx) => [String(it?.category || it?.slot || idx), it])
      : Object.entries(rawItems);

    const nonNullEntries = itemEntries.filter(([, it]) => Boolean(it));
    if (nonNullEntries.length === 0) {
      return res.status(400).json({ message: 'Cart cannot be empty.', error: 'Cart cannot be empty.' });
    }

    const verifiedItemsMap = {};
    const verifiedList = [];

    for (const [slotKey, clientItem] of nonNullEntries) {
      const compId = clientItem?._id || clientItem?.id || clientItem?.productId;
      if (!compId || typeof compId !== 'string' || !mongoose.Types.ObjectId.isValid(compId)) {
        return res.status(400).json({
          message: `Invalid component identifier for ${slotKey}.`,
          error: `Invalid component identifier for ${slotKey}.`,
        });
      }

      const rawQty = clientItem.quantity ?? 1;
      const quantity = Number(rawQty);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
        return res.status(400).json({
          message: 'Invalid component quantity.',
          error: 'Invalid component quantity.',
        });
      }

      const dbDoc = await findComponentById(compId, slotKey);
      if (!dbDoc) {
        return res.status(404).json({
          message: `Component not found for ${slotKey}.`,
          error: `Component not found for ${slotKey}.`,
        });
      }

      const verifiedPart = {
        _id: dbDoc._id,
        productId: dbDoc._id,
        name: dbDoc.name,
        brand: dbDoc.brand,
        category: slotKey,
        price: Number(dbDoc.price) || 0,
        image: dbDoc.imageURL || '',
        imageURL: dbDoc.imageURL || '',
        quantity,
      };

      verifiedItemsMap[slotKey] = verifiedPart;
      verifiedList.push(verifiedPart);
    }

    // Recompute totals strictly from MongoDB prices using 18% GST-inclusive math
    const total = verifiedList.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const gst = Math.round(total - total / 1.18);
    const subtotal = total - gst;
    const status = paymentMethod === 'cod' ? 'PLACED' : 'PAID';

    const order = await Order.create({
      orderId: generateOrderId(),
      userId: reqUserId,
      items: verifiedItemsMap,
      shipping: cleanShipping,
      paymentMethod,
      subtotal,
      gst,
      totalPrice: total,
      status,
      createdAt: new Date(),
    });

    return res.status(201).json(order);
  } catch (error) {
    console.error('Create Order Error:', error);
    return res.status(500).json({ message: 'Failed to place order.', error: 'Failed to place order.' });
  }
});

async function listMyOrders(req, res) {
  try {
    if (!req.user || !(req.user._id || req.user.id)) {
      return res.status(401).json({ message: 'Authentication required.', error: 'Authentication required.' });
    }
    const orders = await Order.find({ userId: req.user._id || req.user.id }).sort({ createdAt: -1 });
    return res.json(orders);
  } catch (error) {
    console.error('Fetch Orders Error:', error);
    return res.status(500).json({ message: 'Failed to fetch orders.', error: 'Failed to fetch orders.' });
  }
}

router.get('/', auth, listMyOrders);
router.get('/my', auth, listMyOrders);

router.get('/:id', auth, async (req, res) => {
  try {
    if (!req.user || !(req.user._id || req.user.id)) {
      return res.status(401).json({ message: 'Authentication required.', error: 'Authentication required.' });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid order identifier.', error: 'Invalid order identifier.' });
    }
    const order = await Order.findById(id).lean();
    if (!order) {
      return res.status(404).json({ message: 'Order not found.', error: 'Order not found.' });
    }
    if (String(order.userId) !== String(req.user._id || req.user.id)) {
      return res.status(403).json({ message: 'Access denied.', error: 'Access denied.' });
    }
    return res.json(order);
  } catch (error) {
    console.error('Fetch Order Error:', error);
    return res.status(500).json({ message: 'Failed to fetch order.', error: 'Failed to fetch order.' });
  }
});

module.exports = router;
