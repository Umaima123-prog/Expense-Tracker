const { Pool } = require('pg');

const required = ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length > 0) {
  // Print only the NAMES of missing settings, never any values.
  console.error('Missing database settings:', missing.join(', '));
  process.exit(1);
}

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  max: 10,
  connectionTimeoutMillis: 5000,
});

// If the DB container is replaced, idle connections die. Without this
// handler that would crash the whole API; with it, the pool drops them.
pool.on('error', (err) => {
  console.error('Idle database client error:', err.message);
});

module.exports = pool;