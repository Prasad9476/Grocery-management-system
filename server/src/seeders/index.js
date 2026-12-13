import { fileURLToPath } from 'url';
import { randomBytes } from 'crypto';
import db from '../config/database.js';
import { initializeDatabase } from '../config/schema.js';
import { User } from '../models/User.js';
import { Store } from '../models/Store.js';
import { hashPassword } from '../utils/password.js';

// One-time admin password, generated only when ADMIN_PASSWORD is not set.
// Never log a reusable well-known default; show the generated password once.
const generateAdminPassword = () => randomBytes(24).toString('base64url');

export const seedDatabase = async () => {
  try {
    console.log('Starting database seed...');

    initializeDatabase();

    // Ensure a default store exists and all existing data is assigned to it
    const store = Store.assignAllDataToDefaultStore();
    console.log(`✓ Default store ready: ${store.name}`);

    // Check if admin user already exists
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@grocery.com';
    const adminExists = User.findByEmail(adminEmail);
    if (!adminExists) {
      const adminPassword = process.env.ADMIN_PASSWORD || generateAdminPassword();
      const passwordWasGenerated = !process.env.ADMIN_PASSWORD;
      await User.create(
        'admin',
        adminEmail,
        await hashPassword(adminPassword),
        'admin',
        store.id
      );
      console.log('✓ Admin user created');
      console.log(`  Email: ${adminEmail}`);
      if (passwordWasGenerated) {
        console.log(`  Password: ${adminPassword}  (generated — change on first login)`);
        console.log('  Set ADMIN_PASSWORD in .env to use a fixed value.');
      }
    } else {
      console.log('✓ Admin user already exists');
    }

    // Seed sample data (optional)
    console.log('✓ Database seeding completed');
  } catch (error) {
    console.error('✗ Seeding error:', error.message);
    throw error;
  }
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seedDatabase()
    .then(() => {
      db.close();
      process.exit(0);
    })
    .catch((error) => {
      console.error(error);
      db.close();
      process.exit(1);
    });
}
