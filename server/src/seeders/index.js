import { fileURLToPath } from 'url';
import db from '../config/database.js';
import { initializeDatabase } from '../config/schema.js';
import { User } from '../models/User.js';
import { Store } from '../models/Store.js';
import { hashPassword } from '../utils/password.js';

export const seedDatabase = async () => {
  try {
    console.log('Starting database seed...');

    initializeDatabase();

    // Ensure a default store exists and all existing data is assigned to it
    const store = Store.assignAllDataToDefaultStore();
    console.log(`✓ Default store ready: ${store.name}`);

    // Check if admin user already exists
    const adminExists = User.findByEmail(process.env.ADMIN_EMAIL || 'admin@grocery.com');
    if (!adminExists) {
      const adminPassword = await hashPassword(process.env.ADMIN_PASSWORD || 'Admin@123');
      User.create(
        'admin',
        process.env.ADMIN_EMAIL || 'admin@grocery.com',
        adminPassword,
        'admin',
        store.id
      );
      console.log('✓ Admin user created');
      console.log(`  Email: ${process.env.ADMIN_EMAIL || 'admin@grocery.com'}`);
      console.log(`  Password: ${process.env.ADMIN_PASSWORD || 'Admin@123'}`);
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
