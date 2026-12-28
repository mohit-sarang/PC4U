const { rateLimit } = require('express-rate-limit');

// Note: The default in-memory store resets whenever the server restarts or sleeps.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many attempts. Please wait 15 minutes and try again.',
    error: 'Too many attempts. Please wait 15 minutes and try again.',
  },
});

const aiReviewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user?._id || req.user?.id || 'anon'),
  message: {
    aiAvailable: false,
    aiStatus: 'rate_limited',
    message: 'Review limit reached. Please wait a few minutes and try again.',
  },
});

module.exports = {
  authLimiter,
  aiReviewLimiter,
};
