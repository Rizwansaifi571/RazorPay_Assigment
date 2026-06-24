require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function runMigrations() {
  try {
    console.log('Starting migrations...');
    const migrationFilePath = path.join(__dirname, '../migrations/001_create_tables.sql');
    const sql = fs.readFileSync(migrationFilePath, 'utf8');

    await pool.query(sql);
    console.log('Migrations completed successfully.');
  } catch (error) {
    console.error('Error running migrations:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runMigrations();
