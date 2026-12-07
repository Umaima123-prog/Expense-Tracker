// test/expenses.ownership.test.js
// One user must never be able to open, edit or delete another user's expense.
//
// Setup: Alice owns one expense. Bob is a different, fully logged-in user.
// For every attempt Bob makes we check two things:
//   1. The API answers 404 "Expense not found" (not 403, so Bob can't even
//      tell that the expense exists).
//   2. Alice's record in PostgreSQL is EXACTLY the same as before: every field,
//      including updated_at, is compared with a snapshot taken at the start.

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { app, pool, connectTestDb, disconnectTestDb, createUserAndLogin, isTestDbName } = require('./helpers');

// Read the expense straight from PostgreSQL (not through the API) as plain JSON,
// so ids and Dates become strings that are easy to compare.
async function readFromDb(id) {
  const { rows } = await pool.query('SELECT * FROM expenses WHERE id = $1', [id]);
  return rows[0] ? JSON.parse(JSON.stringify(rows[0])) : null;
}

describe("Expense ownership: another user's expense is off limits", () => {
  let alice;
  let bob;
  let aliceExpenseId;
  let snapshot; // Alice's expense exactly as stored in the database at the start
  let dbName; // the database these tests really ran against

  before(async () => {
    dbName = await connectTestDb();
    alice = await createUserAndLogin('owner-alice');
    bob = await createUserAndLogin('owner-bob');

    const res = await request(app)
      .post('/api/expenses')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ title: 'Rent', amountCents: 75000, category: 'Bills', date: '2025-05-01' });
    assert.equal(res.status, 201, 'test data should be created');

    aliceExpenseId = res.body._id;
    snapshot = await readFromDb(aliceExpenseId);
    assert.ok(snapshot, 'expense should exist in the database');
    assert.equal(String(snapshot.user_id), alice.user.id);
  });

  after(async () => {
    await disconnectTestDb();
  });

  // Called after each of Bob's attempts
  async function assertAliceExpenseUnchanged() {
    assert.deepEqual(await readFromDb(aliceExpenseId), snapshot, "Alice's expense must not change");
  }

  it('runs against a separate test database, never the real one', async (t) => {
    t.diagnostic(`database: ${dbName}`);
    const { rows } = await pool.query('SELECT current_database() AS name');
    assert.equal(rows[0].name, dbName);
    assert.ok(isTestDbName(dbName), `"${dbName}" must be a test database name`);
    assert.notEqual(dbName, 'expenses', 'must not be the real database');
  });

  it("Bob cannot open Alice's expense (GET /:id -> 404)", async () => {
    const res = await request(app)
      .get(`/api/expenses/${aliceExpenseId}`)
      .set('Authorization', `Bearer ${bob.token}`);

    assert.equal(res.status, 404);
    assert.deepEqual(res.body, { error: 'Expense not found' });
    // Nothing of Alice's data leaks into the response
    assert.ok(!JSON.stringify(res.body).includes('Rent'));
    await assertAliceExpenseUnchanged();
  });

  it("Bob does not see Alice's expense in his list (GET /)", async () => {
    const res = await request(app).get('/api/expenses').set('Authorization', `Bearer ${bob.token}`);

    assert.equal(res.status, 200);
    assert.ok(!res.body.some((e) => e._id === aliceExpenseId), "Alice's expense must not be in Bob's list");
  });

  it("Bob cannot edit Alice's expense (PUT /:id -> 404)", async () => {
    const res = await request(app)
      .put(`/api/expenses/${aliceExpenseId}`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ title: 'Hacked', amountCents: 100, category: 'Other', date: '2020-01-01' });

    assert.equal(res.status, 404);
    assert.deepEqual(res.body, { error: 'Expense not found' });
    await assertAliceExpenseUnchanged();
  });

  it("Bob cannot take over Alice's expense by sending a user field (PUT /:id -> 404)", async () => {
    const res = await request(app)
      .put(`/api/expenses/${aliceExpenseId}`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ user: bob.user.id, title: 'Mine now' });

    assert.equal(res.status, 404);
    await assertAliceExpenseUnchanged();
  });

  it("Bob cannot delete Alice's expense (DELETE /:id -> 404)", async () => {
    const res = await request(app)
      .delete(`/api/expenses/${aliceExpenseId}`)
      .set('Authorization', `Bearer ${bob.token}`);

    assert.equal(res.status, 404);
    assert.deepEqual(res.body, { error: 'Expense not found' });
    await assertAliceExpenseUnchanged();
  });

  it('answers exactly like an id that does not exist, so Bob learns nothing', async () => {
    const missingId = '999999999';
    const [otherUsers, missing] = await Promise.all([
      request(app).get(`/api/expenses/${aliceExpenseId}`).set('Authorization', `Bearer ${bob.token}`),
      request(app).get(`/api/expenses/${missingId}`).set('Authorization', `Bearer ${bob.token}`),
    ]);

    assert.equal(otherUsers.status, missing.status);
    assert.deepEqual(otherUsers.body, missing.body);
  });

  it('Alice can still open her expense afterwards, with the original values', async () => {
    const res = await request(app)
      .get(`/api/expenses/${aliceExpenseId}`)
      .set('Authorization', `Bearer ${alice.token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.title, 'Rent');
    assert.equal(res.body.amountCents, 75000);
    assert.equal(res.body.category, 'Bills');
    assert.equal(res.body.date, '2025-05-01T00:00:00.000Z');
    assert.equal(res.body.user, alice.user.id);
    await assertAliceExpenseUnchanged();
  });

  // Control check, deliberately LAST because it changes the record: the exact
  // same edit and delete Bob tried DO work for the owner. This proves Bob's
  // 404s came from the ownership check, not from a broken route.
  it('the owner can edit and delete the same expense (control)', async () => {
    const edit = await request(app)
      .put(`/api/expenses/${aliceExpenseId}`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ title: 'Rent (edited)' });
    assert.equal(edit.status, 200);
    assert.equal(edit.body.title, 'Rent (edited)');

    const del = await request(app)
      .delete(`/api/expenses/${aliceExpenseId}`)
      .set('Authorization', `Bearer ${alice.token}`);
    assert.equal(del.status, 200);
    assert.equal(await readFromDb(aliceExpenseId), null, 'expense should be gone');
  });
});
