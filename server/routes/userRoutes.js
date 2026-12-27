const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const auth = require('../middleware/auth');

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
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    if (typeof name === 'string' && name.trim()) {
      user.name = name.trim();
    }
    if (typeof phone === 'string') {
      user.phone = phone.trim();
    }
    if (address && typeof address === 'object') {
      user.address = {
        street: typeof address.street === 'string' ? address.street.trim() : (user.address?.street || ''),
        city: typeof address.city === 'string' ? address.city.trim() : (user.address?.city || ''),
        state: typeof address.state === 'string' ? address.state.trim() : (user.address?.state || ''),
        pinCode: typeof address.pinCode === 'string' ? address.pinCode.trim() : (user.address?.pinCode || ''),
      };
    }

    await user.save();
    return res.json(sanitizeUser(user));
  } catch (error) {
    console.error('Update Profile Error:', error);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
});

router.put('/password', auth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new password are required.' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const isMatch = await bcrypt.compare(String(currentPassword), user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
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
