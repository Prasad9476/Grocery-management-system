import dotenv from 'dotenv';
import db, { initializeDatabase } from './config/schema.js';
import app from './app.js';
import { initRealtimeHub } from './utils/realtime.js';
import { startExpiryJob } from './jobs/expiryJob.js';

dotenv.config();

// Initialize database
initializeDatabase();

const PORT = process.env.PORT || 5000;

// Start server
const server = app.listen(PORT, () => {
  console.log(`✓ Server running on http://localhost:${PORT}`);
  console.log(`✓ Database: ${process.env.DB_PATH || 'database.db'}`);
});

// Attach the WebSocket hub for live stock sync
try {
  initRealtimeHub(server);
  console.log('✓ WebSocket hub running on ws://localhost:' + PORT + '/ws');
} catch (error) {
  console.warn('✗ WebSocket hub failed to start:', error.message);
}

// Start background jobs (expiry checks). Unless disabled via env.
if (process.env.ENABLE_EXPIRY_JOB !== 'false') {
  try {
    startExpiryJob();
  } catch (error) {
    console.warn('✗ Expiry job failed to start:', error.message);
  }
}

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n✓ Shutting down gracefully...');
  server.close(() => {
    db.close();
    console.log('✓ Database connection closed');
    process.exit(0);
  });
});
