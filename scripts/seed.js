require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcrypt');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function seed() {
  try {
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash('CFO#ORG@April2026', saltRounds);

    const query = `
      INSERT INTO users (name, email, password_hash, role)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (email) DO NOTHING;
    `;

    await pool.query(query, ['CFO', 'cfo@org.com', passwordHash, 'CFO']);
    console.log('CFO seeded successfully');
  } catch (error) {
    console.error('Error seeding data:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

seed();
