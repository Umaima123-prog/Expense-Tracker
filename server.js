require('dotenv').config({ quiet: true });

const app = require('./app');
const pool = require('./database');

const PORT = Number(process.env.PORT) || 3000;
// Safe default for local runs. Compose sets HOST=0.0.0.0 inside the container.
const HOST = process.env.HOST || '127.0.0.1';

async function start() {
  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET is missing.');
    process.exit(1);
  }

  try {
    await pool.query('SELECT 1');
    console.log('PostgreSQL connected');

    const server = app.listen(PORT, HOST, () => {
      console.log(`Server listening on ${HOST}:${PORT}`);
    });

    // Node as PID 1 in a container has no default SIGTERM handling,
    // so stop cleanly ourselves (otherwise "docker stop" waits 10 seconds).
    const shutdown = () => {
      server.close(() => {
        pool.end().finally(() => process.exit(0));
      });
      setTimeout(() => process.exit(0), 8000).unref();
    };
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (err) {
    // Message only, never connection details.
    console.error('Could not connect to PostgreSQL:', err.message);
    process.exit(1);
  }
}

start();