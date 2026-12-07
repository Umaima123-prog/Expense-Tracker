// models/Expense.js
// Data access and validation for expenses (PostgreSQL).
const pool = require('../database');

const CATEGORIES = ['Food', 'Transport', 'Bills', 'Other'];
const ID_REGEX = /^[1-9]\d{0,17}$/;

// API field name -> database column. Only these can ever appear in SQL.
const COLUMNS = {
  title: 'title',
  amountCents: 'amount_cents',
  category: 'category',
  date: '"date"',
};

const SELECT_COLUMNS = 'id, user_id, title, amount_cents, category, "date", created_at, updated_at';

function isValidId(id) {
  return typeof id === 'string' && ID_REGEX.test(id);
}

// Same JSON shape the old Mongoose documents had (the frontend uses _id).
function toExpense(row) {
  return {
    _id: String(row.id),
    title: row.title,
    amountCents: Number(row.amount_cents),
    category: row.category,
    date: row.date,
    user: String(row.user_id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const isMissing = (v) => v === undefined || v === null;

// Same rules and messages as the old Mongoose schema.
// partial = true (PUT): only check the fields that were sent.
function validate(input, { partial = false } = {}) {
  const data = {};
  const messages = [];
  const check = (field) => (partial ? input[field] !== undefined : true);

  if (check('title')) {
    const v = input.title;
    if (isMissing(v)) messages.push('Title is required');
    else if (typeof v !== 'string') messages.push('title must be a valid string');
    else if (v.trim() === '') messages.push('Title is required');
    else data.title = v.trim();
  }

  if (check('amountCents')) {
    const v = input.amountCents;
    if (isMissing(v)) {
      messages.push('amountCents is required (the amount in cents, e.g. 1250 for 12.50)');
    } else {
      const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
      if (typeof n !== 'number' || Number.isNaN(n)) messages.push('amountCents must be a valid number');
      else if (!Number.isSafeInteger(n)) messages.push('amountCents must be a whole number of cents, e.g. 1250 for 12.50');
      else if (n <= 0) messages.push('Amount must be greater than 0');
      else data.amountCents = n;
    }
  }

  if (check('category')) {
    const v = input.category;
    if (isMissing(v)) messages.push('Category is required');
    else if (typeof v !== 'string' || !CATEGORIES.includes(v)) {
      messages.push('Category must be one of: ' + CATEGORIES.join(', '));
    } else data.category = v;
  }

  // On create, a missing date is fine: the database default is "now".
  if (partial ? input.date !== undefined : input.date !== undefined) {
    const v = input.date;
    if (v === null || v === '') {
      messages.push('Date is required');
    } else if (typeof v !== 'string' && typeof v !== 'number') {
      messages.push('date must be a valid date');
    } else {
      const d = new Date(v);
      const year = d.getUTCFullYear();
      if (Number.isNaN(d.getTime()) || year < 1 || year > 9999) messages.push('date must be a valid date');
      else data.date = d;
    }
  }

  return { data, messages };
}

async function listByUser(userId) {
  const { rows } = await pool.query(
    `SELECT ${SELECT_COLUMNS} FROM expenses WHERE user_id = $1
     ORDER BY "date" DESC, created_at DESC, id DESC`,
    [userId]
  );
  return rows.map(toExpense);
}

async function findOne(id, userId) {
  const { rows } = await pool.query(`SELECT ${SELECT_COLUMNS} FROM expenses WHERE id = $1 AND user_id = $2`, [
    id,
    userId,
  ]);
  return rows[0] ? toExpense(rows[0]) : null;
}

async function create(userId, data) {
  const columns = ['user_id'];
  const values = [userId];
  for (const key of Object.keys(data)) {
    columns.push(COLUMNS[key]);
    values.push(data[key]);
  }
  const placeholders = values.map((_, i) => `$${i + 1}`);
  const { rows } = await pool.query(
    `INSERT INTO expenses (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING ${SELECT_COLUMNS}`,
    values
  );
  return toExpense(rows[0]);
}

async function update(id, userId, data) {
  const sets = [];
  const values = [];
  for (const key of Object.keys(data)) {
    values.push(data[key]);
    sets.push(`${COLUMNS[key]} = $${values.length}`);
  }
  values.push(id, userId);
  const { rows } = await pool.query(
    `UPDATE expenses SET ${sets.join(', ')}, updated_at = now()
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING ${SELECT_COLUMNS}`,
    values
  );
  return rows[0] ? toExpense(rows[0]) : null;
}

async function remove(id, userId) {
  const { rows } = await pool.query('DELETE FROM expenses WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]);
  return rows[0] ? String(rows[0].id) : null;
}

async function summarize(userId, start, end) {
  const { rows } = await pool.query(
    `SELECT category, SUM(amount_cents)::bigint AS total_cents
     FROM expenses
     WHERE user_id = $1 AND "date" >= $2 AND "date" < $3
     GROUP BY category
     ORDER BY category COLLATE "C"`,
    [userId, start, end]
  );
  return rows.map((r) => ({ category: r.category, totalCents: Number(r.total_cents) }));
}

module.exports = { CATEGORIES, isValidId, validate, listByUser, findOne, create, update, remove, summarize };