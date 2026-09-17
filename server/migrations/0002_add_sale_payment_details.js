// 0002 — Adds payment_details to sales to support split payments.
//
// A single sale can now be paid across multiple methods (e.g. ₹300 cash +
// ₹172 card). The primary method stays in payment_method (for refunds and
// legacy reads); the full breakdown is stored as JSON in payment_details.
//
// Idempotent: checks PRAGMA table_info before altering.

export default {
  description: 'Add payment_details column to sales (split-payment support)',

  up({ db }) {
    const cols = db.prepare('PRAGMA table_info(sales)').all();
    if (cols.some(c => c.name === 'payment_details')) {
      console.log('   payment_details already present — nothing to do');
      return;
    }
    db.exec('ALTER TABLE sales ADD COLUMN payment_details TEXT');
    console.log('   added sales.payment_details');
  }
};