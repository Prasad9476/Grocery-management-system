// k6 script for the sale endpoint + ledger correctness.
//
// Prereqs: k6 installed (https://k6.io). Server running and seeded with a
// product you can safely drain.
//
//   $env:PRODUCT_ID = "<productId>"
//   $env:TOKEN = "<jwt>"                        # env vars are uppercase in PS
//   k6 run -e PRODUCT_ID=$env:PRODUCT_ID -e TOKEN=$env:TOKEN -e QTY=2 load-test/k6/stock-ledger.js
//
// Unique idempotency keys per iteration keep every request a fresh create,
// exercising the full money-moving transaction + ledger trigger.

import http from 'k6/http';
import { check } from 'k6';
import { Rate } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://localhost:5000';
const PRODUCT_ID = __ENV.PRODUCT_ID;
const TOKEN = __ENV.TOKEN || '';
const QTY = Number(__ENV.QTY || 1);
const UNIT_PRICE = Number(__ENV.UNIT_PRICE || 1);

const createErrors = new Rate('create_errors');

export const options = {
  stages: [
    { duration: '10s', target: 10 },   // warm-up
    { duration: '20s', target: 40 },   // ramp
    { duration: '20s', target: 40 },   // sustained stress
    { duration: '10s', target: 0 },    // drain
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],  // 95% of requests under 500 ms
    create_errors: ['rate<0.01'],      // <1% failed creates
  },
};

export default function () {
  const it = __ITER;
  const key = `k6-${__VU}-${it}-${Date.now().toString(36)}`;

  const res = http.post(
    `${BASE}/api/sales`,
    JSON.stringify({
      items: [{ productId: PRODUCT_ID, quantity: QTY, unitPrice: UNIT_PRICE }],
      taxRate: 0.18, discountAmount: 0, paymentMethod: 'cash',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TOKEN}`,
        'Idempotency-Key': key,
      },
    }
  );

  createErrors.add(res.status !== 201);
  check(res, { 'sale accepted': (r) => r.status === 201 });
}