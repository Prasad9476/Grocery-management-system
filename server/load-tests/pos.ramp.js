import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL || 'http://localhost:5000/api';
const LOGIN_EMAIL = __ENV.ADMIN_EMAIL || 'admin@grocery.com';
const LOGIN_PASS = __ENV.ADMIN_PASSWORD || 'Admin@123';

// Login once per stage iteration and hammer the POS write path — the primary
// real-world bottleneck (create sale → stock decrement → reports refresh).
export const options = {
  scenarios: {
    ramp_up: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '20s', target: 20 },
        { duration: '30s', target: 40 },
        { duration: '20s', target: 80 },
        { duration: '30s', target: 120 },
        { duration: '20s', target: 0 }
      ],
      gracefulRampDown: '10s'
    }
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1500', 'p(99)<3000']
  }
};

export default function () {
  const loginRes = http.post(`${BASE}/auth/login`, JSON.stringify({
    email: LOGIN_EMAIL,
    password: LOGIN_PASS
  }), { headers: { 'Content-Type': 'application/json' } });

  check(loginRes, { 'login ok': (r) => r.status === 200 });
  const token = loginRes.json('data.token');
  const storeId = loginRes.json('data.user.store_id') || 1;
  const headers = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
    'X-Store-Id': String(storeId)
  };

  // Fetch a real product to hand to the POS.
  const productsRes = http.get(`${BASE}/products?limit=1`, { headers });
  const products = productsRes.json('data');
  if (!products || !products.length) {
    // No data seeded — nothing to sell; still exercise the list endpoint.
    sleep(1);
    return;
  }
  const product = products[0];

  const payload = {
    items: [{
      productId: product.id,
      quantity: 1,
      unitPrice: product.price || 10
    }],
    paymentMethod: 'cash',
    amountPaid: (product.price || 10) + 5
  };

  const saleRes = http.post(`${BASE}/sales`, JSON.stringify(payload), { headers });
  check(saleRes, {
    'sale created': (r) => r.status === 201 || r.status === 200,
    'invoice returned': (r) => r.json('data.invoice_number') !== undefined
  });

  sleep(0.5);
}