#!/usr/bin/env node
// Prints the exact k6 commands (and prereqs) to run the load-test suite.
//   node server/load-tests/run.js
console.log(`
Load-test suite for groceryOS
=============================

Prereqs:
  1. Server running:  npm run dev   (in server/)
  2. k6 installed:    https://k6.io/docs/get-started/installation/

Run:
  k6 run server/load-tests/reports.smoke.js   (read-heavy report fan-out)
  k6 run server/load-tests/pos.ramp.js        (POS write path soak, 1->120 VUs)
  k6 run server/load-tests/search.smoke.js    (FTS5 search + PO suggestion)

Env vars:
  BASE_URL         http base, default http://localhost:5000/api
  ADMIN_EMAIL      login email, default admin@grocery.com
  ADMIN_PASSWORD   login password, default Admin@123
  K6_VUS / K6_DURATION   tunable load profile for search.smoke.js

PowerShell example:
  env:BASE_URL="http://localhost:5000/api"
  k6 run server/load-tests/search.smoke.js
`);
