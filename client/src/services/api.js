import axios from 'axios';

// In dev, Vite proxy forwards /api → localhost:5000.
// In production, the backend serves both static files and /api on the same origin.
// Set VITE_API_BASE_URL only for a truly external backend (e.g. separate domain).
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Add token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle response errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // A 401 from the login/register endpoints is an expected auth failure that
    // should surface as an inline error — not force a redirect to /login.
    const url = error.config?.url || '';
    const isAuthCall = /\/(auth|users)\/(login|register)$/.test(url);
    if (error.response?.status === 401 && !isAuthCall) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;
