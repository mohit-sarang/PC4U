const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  orderId: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  items: { type: mongoose.Schema.Types.Mixed, default: {} },
  shipping: {
    fullName: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    street: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    pinCode: { type: String, default: '' },
  },
  paymentMethod: { type: String, default: 'upi' },
  subtotal: { type: Number, default: 0 },
  gst: { type: Number, default: 0 },
  totalPrice: { type: Number, default: 0 },
  status: { type: String, default: 'PLACED' },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.models.Order || mongoose.model('Order', orderSchema);
