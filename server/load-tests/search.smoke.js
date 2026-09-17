import http from 'k6/http';
import { check, sleep } from 'k6';

// FTS5 full-text search + PO-suggestion load profile. Exercises the search and
// purchasing-intelligence endpoints that back the cashier search box and the
// low-stock purchase-order workflow.
//
//   BASE_URL  = http://localhost:5000/api   (default)
//   ADMIN_EMAIL / ADMIN_PASSWORD            (real seeded creds)
//   K6_RAMP / K6_VUS / K6_DURATION          (tunable)
const BASE = __ENV.BASE_URL || 'http://localhost:5000/api';
const LOGIN_EMAIL = __ENV.ADMIN_EMAIL || 'admin@grocery.com';
const LOGIN_PASS = __ENV.ADMIN_PASSWORD || 'Admin@123';

// Dictionary of realistic product/search terms to fan out across the FTS index.
const TERMS = ['milk', 'rice', 'oil', 'bread', 'sugar', 'salt', 'tea', 'soap',
  'flour', 'butter', 'cheese', 'juice', 'chips', 'pasta', 'eggs', 'water'];

export const options = {
  scenarios: {
    fts_search: {
      executor: 'constant-vus',
      vus: __ENV.K6_VUS ? parseInt(__ENV.K6_VUS) : 20,
      duration: __ENV.K6_DURATION || '60s'
    }
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800']
  }
};

export default function () {
  const loginRes = http.post(`${BASE}/auth/login`, JSON.stringify({
    email: LOGIN_EMAIL,
    password: LOGIN_PASS
  }), { headers: { 'Content-Type': 'application/json' } });

  check(loginRes, { 'login ok': (r) => r.status === 200 });
  if (loginRes.status !== 200) {
    console.error(`Login failed (${loginRes.status}): ${loginRes.body.slice(0, 200)}`);
    return;
  }

  const token = loginRes.json('data.token');
  const headers = { 'Authorization': `Bearer ${token}` };

  // 70% exercised by the low-latency search path, 30% by the heavier
  // PO-suggestion + forecast endpoints.
  const term = TERMS[Math.floor(Math.random() * TERMS.length)];

  if (Math.random() < 0.7) {
    const res = http.get(`${BASE}/search?q=${encodeURIComponent(term)}`, { headers });
    check(res, {
      'search returns 200': (r) => r.status === 200,
      'search < 400ms': (r) => r.timings.duration < 400
    });
  } else {
    const res = http.get(`${BASE}/reports/low-stock-po-suggestions`, { headers });
    check(res, {
      'po-suggestions returns 200': (r) => r.status === 200,
      'po-suggestions < 1s': (r) => r.timings.duration < 1000
    });
  }

  sleep(0.5);
}
