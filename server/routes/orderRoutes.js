const express = require('express');
const Order = require('../models/Order');
const auth = require('../middleware/auth');

const router = express.Router();

function generateOrderId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `PC4U-${code}`;
}

router.post('/', auth, async (req, res) => {
  try {
    const {
      items = {},
      shipping = {},
      paymentMethod = 'upi',
      subtotal = 0,
      gst = 0,
      totalPrice = 0,
    } = req.body || {};

    const order = await Order.create({
      orderId: generateOrderId(),
      userId: req.user.id,
      items,
      shipping: {
        fullName: shipping.fullName || '',
        email: shipping.email || '',
        phone: shipping.phone || '',
        street: shipping.street || '',
        city: shipping.city || '',
        state: shipping.state || '',
        pinCode: shipping.pinCode || '',
      },
      paymentMethod,
      subtotal,
      gst,
      totalPrice,
      status: 'PLACED',
      createdAt: new Date(),
    });

    return res.status(201).json(order);
  } catch (error) {
    console.error('Create Order Error:', error);
    return res.status(500).json({ error: 'Failed to place order.' });
  }
});

router.get('/my', auth, async (req, res) => {
  try {
    const orders = await Order.find({ userId: req.user.id }).sort({ createdAt: -1 });
    return res.json(orders);
  } catch (error) {
    console.error('Fetch Orders Error:', error);
    return res.status(500).json({ error: 'Failed to fetch orders.' });
  }
});

module.exports = router;
