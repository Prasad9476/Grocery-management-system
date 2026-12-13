import jwt from 'jsonwebtoken';

const isPlaceholder = (secret) => {
  return !secret || secret.length < 32 || secret.includes('your_super_secret') || secret === 'fallback_secret_key' || secret === 'generate_a_random_64_char_hex_string';
};

export const getJwtSecret = () => {
  return process.env.JWT_SECRET || null;
};

export const generateToken = (userId, role, storeId) => {
  const JWT_SECRET = getJwtSecret();
  if (isPlaceholder(JWT_SECRET)) {
    throw new Error('JWT_SECRET not configured');
  }
  return jwt.sign(
    { userId, role, storeId: storeId || null },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRY || '7d' }
  );
};

export const verifyToken = (token) => {
  const JWT_SECRET = getJwtSecret();
  if (isPlaceholder(JWT_SECRET)) {
    return null;
  }
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
};

export const decodeToken = (token) => {
  return jwt.decode(token);
};
