const mongoose = require('mongoose');
const {
  PHONE_REGEX,
  PIN_REGEX,
  EMAIL_REGEX,
  NAME_REGEX,
  PLACE_REGEX,
} = require('../utils/validators');

const optionalMatch = (regex) => ({
  validator: (v) => !v || regex.test(v),
  message: 'Invalid format.',
});

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    uppercase: true,
    maxlength: 60,
    match: NAME_REGEX,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    match: EMAIL_REGEX,
  },
  passwordHash: { type: String, required: true },
  phone: {
    type: String,
    default: '',
    trim: true,
    maxlength: 10,
    validate: optionalMatch(PHONE_REGEX),
  },
  address: {
    street: {
      type: String,
      default: '',
      trim: true,
      uppercase: true,
      maxlength: 200,
    },
    city: {
      type: String,
      default: '',
      trim: true,
      uppercase: true,
      maxlength: 50,
      validate: optionalMatch(PLACE_REGEX),
    },
    state: {
      type: String,
      default: '',
      trim: true,
      uppercase: true,
      maxlength: 50,
      validate: optionalMatch(PLACE_REGEX),
    },
    pinCode: {
      type: String,
      default: '',
      trim: true,
      maxlength: 6,
      validate: optionalMatch(PIN_REGEX),
    },
  },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
