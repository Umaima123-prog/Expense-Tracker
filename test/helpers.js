// test/helpers.js
// Shared setup for the tests: check we are connected to the SEPARATE test
// database, create test users through the real API, and clean up afterwards.
//
// SAFETY RULES
//   - test/setup.js (preloaded with --require) points database.js at the
//     test database. Here we check again, in the database itself, that the
//     name we are connected to is a test name before touching any data.
//   - Connection settings are never printed.

const crypto = require('crypto');
const request = require('supertest');

const pool = require('../database');
const app = require('../app');

// All test users get an email on this domain, so we can always find (and
// delete) them again. ".test" is a reserved domain that can never be real.
const TEST_EMAIL_DOMAIN = 'expense-tests.example.test';

// A database name counts as a "test" name only if it is "test" or ends with
// "_test" / "-test", for example "expenses_test".
function isTestDbName(name) {
  return typeof name === 'string' && /(^|[_-])test$/i.test(name);
}

function refuse(reason) {
  throw new Error(`Refusing to run tests: ${reason}`);
}

// Ask the server which database we are really in
async function currentDbName() {
  const { rows } = await pool.query('SELECT current_database() AS name');
  return rows[0].name;
}

async function connectTestDb() {
  let name;
  try {
    name = await currentDbName();
  } catch (err) {
    throw new Error(
      `Could not connect to the test database: ${err.message}. ` +
        'Start it with: docker compose --profile test up -d --wait db_test'
    );
  }
  if (!isTestDbName(name)) refuse(`connected database "${name}" is not a test database.`);

  // Remove leftovers from an EARLIER run that crashed before cleaning up.
  // Only users older than 10 minutes: the test files run in parallel, and we
  // must not delete users that another test file is using right now.
  await pool.query(
    `DELETE FROM users WHERE email LIKE $1 AND created_at < now() - interval '10 minutes'`,
    [`%@${TEST_EMAIL_DOMAIN}`]
  );

  return name;
}

// Ids of the users created by THIS test file, deleted again at the end
const createdUserIds = [];

async function disconnectTestDb() {
  try {
    if (createdUserIds.length > 0) {
      if (!isTestDbName(await currentDbName())) refuse('cleanup was asked to run on a non-test database.');
      // Expenses are removed by ON DELETE CASCADE
      await pool.query('DELETE FROM users WHERE id = ANY($1::bigint[])', [createdUserIds]);
      createdUserIds.length = 0;
    }
  } finally {
    await pool.end();
  }
}

// Register a brand-new user through POST /api/auth/register, log in through
// POST /api/auth/login, and return { token, user }.
async function createUserAndLogin(label) {
  const email = `${label}-${crypto.randomBytes(6).toString('hex')}@${TEST_EMAIL_DOMAIN}`;
  const password = 'test-password-123';

  const registerRes = await request(app).post('/api/auth/register').send({ email, password });
  if (registerRes.status !== 201) {
    throw new Error(`Register failed with status ${registerRes.status}`);
  }
  // Remember the user right away, so it is cleaned up even if login fails
  createdUserIds.push(registerRes.body.user.id);

  const loginRes = await request(app).post('/api/auth/login').send({ email, password });
  if (loginRes.status !== 200 || !loginRes.body.token) {
    throw new Error(`Login failed with status ${loginRes.status}`);
  }

  return { token: loginRes.body.token, user: loginRes.body.user };
}

module.exports = {
  app,
  pool,
  connectTestDb,
  disconnectTestDb,
  createUserAndLogin,
  isTestDbName,
};
