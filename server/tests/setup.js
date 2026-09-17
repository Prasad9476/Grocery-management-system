import dotenv from 'dotenv';
import fs from 'fs';

dotenv.config();

// Use a separate, per-worker test database file. The pid suffix keeps parallel
// jest workers from unlinking each other's DB file.
process.env.DB_PATH = `test_database_${process.pid}.db`;

// Clean up any leftover DB file from a previous (crashed/interrupted) run.
if (fs.existsSync(process.env.DB_PATH)) {
  fs.unlinkSync(process.env.DB_PATH);
}

// Clean up after every test run so no litter files accumulate.
// afterAll runs once per worker after all test suites in that file finish.
afterAll(() => {
  try {
    if (fs.existsSync(process.env.DB_PATH)) {
      fs.unlinkSync(process.env.DB_PATH);
    }
  } catch {
    // Best-effort: if the DB handle is still open (e.g. the test's own
    // afterAll closes it after ours fires), the OS will clean it up anyway.
  }
});