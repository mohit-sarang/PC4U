const mongoose = require('mongoose');
const {
  PHONE_REGEX,
  PIN_REGEX,
  EMAIL_REGEX,
  NAME_REGEX,
  PLACE_REGEX,
} = require('../utils/validators');

const orderSchema = new mongoose.Schema({
  orderId: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  items: { type: mongoose.Schema.Types.Mixed, default: {} },
  shipping: {
    fullName: { type: String, required: true, trim: true, maxlength: 60, match: NAME_REGEX },
    email: { type: String, required: true, trim: true, lowercase: true, match: EMAIL_REGEX },
    phone: { type: String, required: true, trim: true, maxlength: 10, match: PHONE_REGEX },
    street: { type: String, required: true, trim: true, minlength: 5, maxlength: 200 },
    city: { type: String, required: true, trim: true, maxlength: 50, match: PLACE_REGEX },
    state: { type: String, required: true, trim: true, maxlength: 50, match: PLACE_REGEX },
    pinCode: { type: String, required: true, trim: true, maxlength: 6, match: PIN_REGEX },
  },
  paymentMethod: { type: String, default: 'upi' },
  subtotal: { type: Number, default: 0 },
  gst: { type: Number, default: 0 },
  totalPrice: { type: Number, default: 0 },
  status: { type: String, default: 'PLACED' },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.models.Order || mongoose.model('Order', orderSchema);
