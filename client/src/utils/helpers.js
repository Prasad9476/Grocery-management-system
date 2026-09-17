import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const formatCurrency = (value) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR'
  }).format(value);
};

export const formatDate = (date) => {
  return new Date(date).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

export const formatTime = (date) => {
  return new Date(date).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit'
  });
};

export const calculatePercentage = (value, total) => {
  if (total === 0) return 0;
  return ((value / total) * 100).toFixed(2);
};

// Levenshtein distance (for near-duplicate detection)
const levenshtein = (a, b) => {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]) + 1;
    }
  }
  return dp[m][n];
};

// Returns existing names that look similar to the input (soft duplicate warning).
// Exact matches are excluded — those are enforced by the server as hard duplicates.
export const findSimilarNames = (input, existingNames, threshold = 0.3) => {
  const q = input.trim().toLowerCase();
  if (!q || q.length < 3) return [];
  return existingNames.filter(name => {
    const n = String(name || '').trim().toLowerCase();
    if (!n || n === q) return false;
    if (n.includes(q) || q.includes(n)) return true;
    return levenshtein(n, q) / Math.max(n.length, q.length) < threshold;
  });
};

// Deterministic category label visuals for POS tiles. Known categories get a
// curated color + emoji; anything else is derived from a stable hash so the
// same category always renders the same way.
const KNOWN_CATEGORIES = {
  'fruits': { color: 'from-rose-500/20 to-rose-500/5 border-rose-500/30 text-rose-300', accent: 'border-rose-500/50', emoji: '🍎' },
  'vegetables': { color: 'from-emerald-500/20 to-emerald-500/5 border-emerald-500/30 text-emerald-300', accent: 'border-emerald-500/50', emoji: '🥦' },
  'bakery': { color: 'from-amber-500/20 to-amber-500/5 border-amber-500/30 text-amber-300', accent: 'border-amber-500/50', emoji: '🍞' },
  'dairy': { color: 'from-sky-500/20 to-sky-500/5 border-sky-500/30 text-sky-300', accent: 'border-sky-500/50', emoji: '🥛' },
  'eggs': { color: 'from-yellow-500/20 to-yellow-500/5 border-yellow-500/30 text-yellow-300', accent: 'border-yellow-500/50', emoji: '🥚' },
  'beverages': { color: 'from-cyan-500/20 to-cyan-500/5 border-cyan-500/30 text-cyan-300', accent: 'border-cyan-500/50', emoji: '🥤' },
  'meat': { color: 'from-red-500/20 to-red-500/5 border-red-500/30 text-red-300', accent: 'border-red-500/50', emoji: '🍖' },
  'snacks': { color: 'from-orange-500/20 to-orange-500/5 border-orange-500/30 text-orange-300', accent: 'border-orange-500/50', emoji: '🍿' },
  'frozen': { color: 'from-indigo-500/20 to-indigo-500/5 border-indigo-500/30 text-indigo-300', accent: 'border-indigo-500/50', emoji: '🧊' },
  'grocery': { color: 'from-slate-500/20 to-slate-500/5 border-slate-500/30 text-slate-300', accent: 'border-slate-500/50', emoji: '🛒' },
};

const PALETTES = [
  { color: 'from-sky-500/20 to-sky-500/5 border-sky-500/30 text-sky-300', accent: 'border-sky-500/50', emoji: '📦' },
  { color: 'from-violet-500/20 to-violet-500/5 border-violet-500/30 text-violet-300', accent: 'border-violet-500/50', emoji: '🧺' },
  { color: 'from-teal-500/20 to-teal-500/5 border-teal-500/30 text-teal-300', accent: 'border-teal-500/50', emoji: '🍯' },
  { color: 'from-pink-500/20 to-pink-500/5 border-pink-500/30 text-pink-300', accent: 'border-pink-500/50', emoji: '🍬' },
  { color: 'from-lime-500/20 to-lime-500/5 border-lime-500/30 text-lime-300', accent: 'border-lime-500/50', emoji: '🥗' },
  { color: 'from-blue-500/20 to-blue-500/5 border-blue-500/30 text-blue-300', accent: 'border-blue-500/50', emoji: '🧴' },
];

// Stable 32-bit FNV-1a hash of a string.
const fnvHash = (str) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

export const categoryVisuals = (categoryName) => {
  const name = String(categoryName || '').trim().toLowerCase();
  if (!name) return { ...PALETTES[0] };
  for (const [key, visual] of Object.entries(KNOWN_CATEGORIES)) {
    if (key === name || name.includes(key) || key.includes(name)) return visual;
  }
  return PALETTES[fnvHash(name) % PALETTES.length];
};
