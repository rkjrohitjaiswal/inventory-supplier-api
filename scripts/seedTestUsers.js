const environment = require('../src/config/environment');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const User = require('../src/models/User');

const ALLOWED_ENVS = ['development', 'test'];

const SEED_ACCOUNTS = [
  {
    name: 'Dev Seed Admin',
    email: process.env.SEED_ADMIN_EMAIL || 'seed.admin@example.org',
    passwordEnv: 'SEED_ADMIN_PASSWORD',
    role: 'admin'
  },
  {
    name: 'Dev Seed Manager',
    email: process.env.SEED_MANAGER_EMAIL || 'seed.manager@example.org',
    passwordEnv: 'SEED_MANAGER_PASSWORD',
    role: 'manager'
  },
  {
    name: 'Dev Seed Staff',
    email: process.env.SEED_STAFF_EMAIL || 'seed.staff@example.org',
    passwordEnv: 'SEED_STAFF_PASSWORD',
    role: 'staff'
  }
];

async function seedTestUsers() {
  if (!ALLOWED_ENVS.includes(environment.nodeEnv)) {
    throw new Error(`Seed script is restricted to development/test environments (current NODE_ENV=${environment.nodeEnv})`);
  }

  for (const account of SEED_ACCOUNTS) {
    const password = process.env[account.passwordEnv];
    if (!password || password.length < 8) {
      throw new Error(`Missing or short ${account.passwordEnv} (minimum 8 characters required)`);
    }
  }

  await connectDatabase();
  try {
    const results = [];
    for (const account of SEED_ACCOUNTS) {
      const email = account.email.toLowerCase().trim();
      const existing = await User.findOne({ email }).select('_id email role');
      if (existing) {
        results.push({ email: existing.email, role: existing.role, status: 'skipped_existing' });
        continue;
      }

      const created = await User.create({
        name: account.name,
        email,
        password: process.env[account.passwordEnv],
        role: account.role,
        isActive: true
      });
      results.push({ email: created.email, role: created.role, status: 'created' });
    }
    return results;
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module) {
  seedTestUsers()
    .then((results) => {
      console.log('Seed completed:', JSON.stringify(results));
      process.exit(0);
    })
    .catch((error) => {
      console.error('Seed failed:', error.message);
      process.exit(1);
    });
}

module.exports = { seedTestUsers };
