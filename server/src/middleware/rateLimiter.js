import rateLimit from 'express-rate-limit';

// Brute-force/credential-stuffing protection on auth endpoints
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many login attempts, please try again later' }
});

export const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many registration attempts, please try again later' }
});

// General-purpose limiter for all mutating routes (POST/PUT/PATCH/DELETE).
// Higher threshold than auth endpoints — protects against a single misbehaving
// or compromised client hammering the API without inconveniencing normal use.
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many requests, please try again later' }
});
