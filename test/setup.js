// test/setup.js
// Preloaded into every test process (see "test" script in package.json).
// It points database.js at the throwaway test database BEFORE any app code
// is loaded, and refuses to run against anything that is not a test database.
//
// Start the test database with:
//   docker compose --profile test up -d --wait db_test
//
// Override with TEST_DB_HOST / TEST_DB_PORT / TEST_DB_NAME / TEST_DB_USER /
// TEST_DB_PASSWORD if you use a different server. Values are never printed.

const isTestDbName = (name) => typeof name === 'string' && /(^|[_-])test$/i.test(name);
const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '::1'];

const host = process.env.TEST_DB_HOST || '127.0.0.1';
const name = process.env.TEST_DB_NAME || 'expenses_test';

if (!isTestDbName(name)) {
  throw new Error('Refusing to run tests: TEST_DB_NAME must be a test name, e.g. "expenses_test".');
}
if (!LOCAL_HOSTS.includes(host)) {
  throw new Error('Refusing to run tests: TEST_DB_HOST must be localhost.');
}

// Overwrite (not "default") so a real DB_* from the shell or .env is never used.
process.env.DB_HOST = host;
process.env.DB_PORT = process.env.TEST_DB_PORT || '55432';
process.env.DB_NAME = name;
process.env.DB_USER = process.env.TEST_DB_USER || 'test';
process.env.DB_PASSWORD = process.env.TEST_DB_PASSWORD || 'test';

// Tests sign their own tokens through the real login route.
process.env.JWT_SECRET = process.env.JWT_SECRET_TEST || 'test-only-secret-not-used-anywhere-else';
process.env.JWT_EXPIRES_IN = '1d';
