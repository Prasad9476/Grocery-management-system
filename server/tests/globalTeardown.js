import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Global teardown — runs in the main Jest process AFTER all workers have
// exited, so DB file handles are guaranteed closed (important on Windows).
export default async function globalTeardown() {
  const serverDir = path.join(__dirname, '..');
  const files = fs.readdirSync(serverDir).filter(f => /^test_database.*\.db(-shm|-wal)?$/.test(f));
  for (const f of files) {
    try {
      fs.unlinkSync(path.join(serverDir, f));
    } catch {
      // Best-effort only.
    }
  }
}
