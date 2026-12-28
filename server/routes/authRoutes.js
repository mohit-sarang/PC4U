const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { authLimiter } = require('../middleware/rateLimiters');
const {
  validateFullName,
  validateEmail,
  validatePassword,
} = require('../utils/validators');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'pc4u-dev-secret';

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

function signToken(user) {
  return jwt.sign(
    { id: String(user._id), email: user.email },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

router.post('/register', authLimiter, async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        message: 'Invalid input format.',
        error: 'Invalid input format.',
      });
    }
    const trimmedName = name.trim().toUpperCase();
    const normalizedEmail = email.trim().toLowerCase();
    const rawPassword = password;

    const errors = {};
    const nameErr = validateFullName(trimmedName);
    if (nameErr) errors.fullName = nameErr;
    const emailErr = validateEmail(normalizedEmail);
    if (emailErr) errors.email = emailErr;
    const passwordErr = validatePassword(rawPassword);
    if (passwordErr) errors.password = passwordErr;

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        message: 'Please fix the highlighted fields.',
        error: 'Please fix the highlighted fields.',
        errors,
      });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({
        error: 'An account with this email already exists.',
        errors: { email: 'An account with this email already exists.' },
      });
    }

    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      passwordHash,
    });

    const token = signToken(user);
    return res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (error) {
    console.error('Register Error:', error);
    return res.status(500).json({ error: 'Failed to create account.' });
  }
});

router.post('/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        message: 'Invalid input format.',
        error: 'Invalid input format.',
      });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const rawPassword = password;

    const errors = {};
    const emailErr = validateEmail(normalizedEmail);
    if (emailErr) errors.email = emailErr;
    const passwordErr = validatePassword(rawPassword);
    if (passwordErr) errors.password = passwordErr;

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        message: 'Please fix the highlighted fields.',
        error: 'Please fix the highlighted fields.',
        errors,
      });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(rawPassword, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user);
    return res.json({ token, user: sanitizeUser(user) });
  } catch (error) {
    console.error('Login Error:', error);
    return res.status(500).json({ error: 'Failed to sign in.' });
  }
});

module.exports = router;
