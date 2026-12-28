const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const auth = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiters');
const {
  validateFullName,
  validatePhone,
  validatePinCode,
  validateStreet,
  validateCityOrState,
  validatePassword,
} = require('../utils/validators');

const router = express.Router();

function sanitizeUser(user) {
  return {
    id: user._id,
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    address: {
      street: user.address?.street || '',
      city: user.address?.city || '',
      state: user.address?.state || '',
      pinCode: user.address?.pinCode || '',
    },
    createdAt: user.createdAt,
  };
}

router.get('/profile', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash');
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    return res.json(sanitizeUser(user));
  } catch (error) {
    console.error('Get Profile Error:', error);
    return res.status(500).json({ error: 'Failed to fetch profile.' });
  }
});

router.put('/profile', auth, async (req, res) => {
  try {
    const { name, phone, address } = req.body || {};
    const trimmedName = String(name || '').trim().toUpperCase();
    const trimmedPhone = String(phone || '').trim();
    const trimmedStreet = String(address?.street || '').trim().toUpperCase();
    const trimmedCity = String(address?.city || '').trim().toUpperCase();
    const trimmedState = String(address?.state || '').trim().toUpperCase();
    const trimmedPin = String(address?.pinCode || '').trim();

    const errors = {};
    const nameErr = validateFullName(trimmedName);
    if (nameErr) errors.fullName = nameErr;

    const phoneErr = validatePhone(trimmedPhone, { required: false });
    if (phoneErr) errors.phone = phoneErr;

    const streetErr = validateStreet(trimmedStreet, { required: false });
    if (streetErr) errors.street = streetErr;

    const cityErr = validateCityOrState(trimmedCity, 'City', { required: false });
    if (cityErr) errors.city = cityErr;

    const stateErr = validateCityOrState(trimmedState, 'State', { required: false });
    if (stateErr) errors.state = stateErr;

    const pinErr = validatePinCode(trimmedPin, { required: false });
    if (pinErr) errors.pinCode = pinErr;

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        message: 'Please fix the highlighted fields.',
        error: 'Please fix the highlighted fields.',
        errors,
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    user.name = trimmedName;
    user.phone = trimmedPhone;
    user.address = {
      street: trimmedStreet,
      city: trimmedCity,
      state: trimmedState,
      pinCode: trimmedPin,
    };

    await user.save();
    return res.json(sanitizeUser(user));
  } catch (error) {
    console.error('Update Profile Error:', error);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
});

router.put('/password', auth, authLimiter, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({
        message: 'Invalid input format.',
        error: 'Invalid input format.',
      });
    }
    const errors = {};
    if (!currentPassword) {
      errors.currentPassword = 'Enter your current password.';
    }
    const newPassErr = validatePassword(newPassword);
    if (newPassErr) {
      errors.newPassword = newPassErr;
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        message: 'Please fix the highlighted fields.',
        error: 'Please fix the highlighted fields.',
        errors,
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const isMatch = await bcrypt.compare(String(currentPassword), user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({
        error: 'Current password is incorrect.',
        errors: { currentPassword: 'Current password is incorrect.' },
      });
    }

    user.passwordHash = await bcrypt.hash(String(newPassword), 10);
    await user.save();

    return res.json({ message: 'Password updated.' });
  } catch (error) {
    console.error('Update Password Error:', error);
    return res.status(500).json({ error: 'Failed to update password.' });
  }
});

module.exports = router;
