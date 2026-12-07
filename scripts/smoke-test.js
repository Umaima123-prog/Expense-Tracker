
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const BASE_URL = 'http://127.0.0.1:3001';
const DEADLINE_MS = 60_000;

// Send an HTTP request to the running API.
async function api(path, options = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.token
        ? { Authorization: `Bearer ${options.token}` }
        : {}),
      ...options.headers,
    },
  });

  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}

// Wait for the API to become ready, but never wait forever.
async function waitForApi() {
  const deadline = Date.now() + DEADLINE_MS;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${BASE_URL}/readyz`);
      if (response.ok) {
        console.log('API is ready.');
        return;
      }
    } catch {
      // API may still be starting.
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error('API did not become ready within 60 seconds.');
}

async function registerAndLogin(label) {
  const email = `${label}-${randomUUID()}@expense-tests.example.test`;
  const password = 'smoke-test-password-123';

  const register = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  assert.equal(register.status, 201, 'Registration should succeed');

  const login = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  assert.equal(login.status, 200, 'Login should succeed');
  assert.ok(login.body.token, 'Login should return a token');

  return login.body.token;
}

async function addExpense(token, expense) {
  const response = await api('/api/expenses', {
    method: 'POST',
    token,
    body: JSON.stringify(expense),
  });

  assert.equal(response.status, 201, 'Expense creation should succeed');
  assert.ok(response.body._id, 'Created expense should have an ID');

  return response.body;
}

async function checkSummary(token, month, expected) {
  const response = await api(
    `/api/expenses/summary?month=${month}`,
    { token }
  );

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, expected);

  console.log(`Monthly summary verified: ${month}`);
}

async function main() {
  await waitForApi();

  // Each run creates fresh users so old test data cannot affect totals.
  const userAToken = await registerAndLogin('smoke-user-a');
  const userBToken = await registerAndLogin('smoke-user-b');

  // User A: March 2025
  await addExpense(userAToken, {
    title: 'Food',
    amountCents: 1250,
    category: 'Food',
    date: '2025-03-05',
  });

  await addExpense(userAToken, {
    title: 'Transport',
    amountCents: 750,
    category: 'Transport',
    date: '2025-03-10',
  });

  // User A: April 2025
  await addExpense(userAToken, {
    title: 'Food next month',
    amountCents: 900,
    category: 'Food',
    date: '2025-04-05',
  });

  // User B: March 2025
  const userBExpense = await addExpense(userBToken, {
    title: 'Bills',
    amountCents: 3000,
    category: 'Bills',
    date: '2025-03-15',
  });

  // Verify exact monthly totals and category amounts.
  await checkSummary(userAToken, '2025-03', {
    month: '2025-03',
    totalCents: 2000,
    categories: [
      { category: 'Food', totalCents: 1250 },
      { category: 'Transport', totalCents: 750 },
    ],
  });

  await checkSummary(userAToken, '2025-04', {
    month: '2025-04',
    totalCents: 900,
    categories: [
      { category: 'Food', totalCents: 900 },
    ],
  });

  await checkSummary(userBToken, '2025-03', {
    month: '2025-03',
    totalCents: 3000,
    categories: [
      { category: 'Bills', totalCents: 3000 },
    ],
  });

  // User A must not see User B's expense in the list.
  const userAList = await api('/api/expenses', { token: userAToken });
  assert.equal(userAList.status, 200);
  assert.ok(Array.isArray(userAList.body));
  assert.ok(
    !userAList.body.some((expense) => expense._id === userBExpense._id),
    'User A must not see User B expense in their list'
  );

  // User A must not fetch User B's expense by ID.
  const forbiddenFetch = await api(
    `/api/expenses/${userBExpense._id}`,
    { token: userAToken }
  );

  assert.equal(forbiddenFetch.status, 404);
  assert.deepEqual(forbiddenFetch.body, { error: 'Expense not found' });

  console.log('PASS: all Exercise 5 smoke checks passed.');
}

main().catch((error) => {
  console.error('SMOKE TEST FAILED:', error.message);
  process.exitCode = 1;
});
