import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';

// Pre-authorized credentials. Set via environment when running the suite:
//   BASE_URL  = http://localhost:5000/api  (default)
//   ADMIN_EMAIL / ADMIN_PASSWORD           (used to mint an admin token)
//   K6_RAMP / K6_VUS / K6_DURATION         (tunable load profile)
const BASE = __ENV.BASE_URL || 'http://localhost:5000/api';
const LOGIN_EMAIL = __ENV.ADMIN_EMAIL || 'admin@grocery.com';
const LOGIN_PASS = __ENV.ADMIN_PASSWORD || 'Admin@123';

// Mint one admin token per VU up-front (legitimate usage pattern).
// k6 login is an IO-heavy cold path; we model the steady-state API fan-out.
export default function () {
  const loginRes = http.post(`${BASE}/auth/login`, JSON.stringify({
    email: LOGIN_EMAIL,
    password: LOGIN_PASS
  }), { headers: { 'Content-Type': 'application/json' } });

  check(loginRes, { 'login returns 200': (r) => r.status === 200 });
  if (loginRes.status !== 200) {
    console.error(`Login failed (${loginRes.status}): ${loginRes.body.slice(0, 200)}`);
    return;
  }

  const token = loginRes.json('data.token');
  const headers = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  };

  // Weighted mix of read-heavy report endpoints.
  const endpoints = [
    ['/reports/dashboard/summary?startDate=2026-01-01&endDate=2026-09-08', 0.35],
    ['/reports/sales/daily?days=30',                         0.20],
    ['/reports/low-stock-po-suggestions',                    0.15],
    ['/reports/forecast?days=7&historyDays=30',             0.10],
    ['/products?limit=20',                                   0.10],
    ['/reports/sales/by-category',                           0.10]
  ];

  const picked = weightedPick(endpoints);

  const res = http.get(`${BASE}${picked[0]}`, { headers });
  check(res, {
    ['GET ' + picked[0] + ' returns 200']: (r) => r.status === 200,
    'response < 1s': (r) => r.timings.duration < 1000
  });

  sleep(1);
}

function weightedPick(pairs) {
  const total = pairs.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const pair of pairs) {
    r -= pair[1];
    if (r <= 0) return pair;
  }
  return pairs[pairs.length - 1];
}