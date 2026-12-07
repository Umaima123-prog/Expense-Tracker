const express = require('express');
const Expense = require('../models/Expense');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../middleware/httpError');

const router = express.Router();

// Only take the fields we allow from the request body, so nobody can send
// { user: ... } or { id: ... } and move an expense to another account.
function pickExpenseFields(body) {
  if (body.amount !== undefined) {
    throw httpError(400, 'The "amount" field is no longer supported. Send "amountCents" (whole cents, e.g. 1250 for 12.50).');
  }
  const data = {};
  ['title', 'amountCents', 'category', 'date'].forEach((field) => {
    if (body[field] !== undefined) data[field] = body[field];
  });
  return data;
}

// Runs for every route with ":id". A wrong format stops here with a 400.
router.param('id', (req, res, next, id) => {
  if (!Expense.isValidId(id)) {
    return next(httpError(400, `Invalid expense id: ${id}`));
  }
  next();
});

// GET /api/expenses -> list MY expenses, newest date first
router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await Expense.listByUser(req.user._id));
  })
);

// GET /api/expenses/summary?month=YYYY-MM -> totals per category for one month
// Must come BEFORE "/:id", otherwise "summary" would be treated as an id.
router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    let month = req.query.month;

    if (!month) {
      const now = new Date();
      month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      throw httpError(400, 'Invalid month format. Use YYYY-MM, for example 2026-11');
    }

    const [year, monthNumber] = month.split('-').map(Number);

    // First moment of this month and of next month, in UTC.
    const start = new Date(Date.UTC(year, monthNumber - 1, 1));
    const end = new Date(Date.UTC(year, monthNumber, 1));

    const categories = await Expense.summarize(req.user._id, start, end);
    const totalCents = categories.reduce((sum, c) => sum + c.totalCents, 0);

    res.json({ month, totalCents, categories });
  })
);

// GET /api/expenses/:id -> one of MY expenses
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const expense = await Expense.findOne(req.params.id, req.user._id);
    if (!expense) throw httpError(404, 'Expense not found');
    res.json(expense);
  })
);

// POST /api/expenses -> create a new expense
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { data, messages } = Expense.validate(pickExpenseFields(req.body || {}));
    if (messages.length > 0) {
      return res.status(400).json({ error: 'Validation failed', messages });
    }
    // The owner always comes from the token, never from the body
    const expense = await Expense.create(req.user._id, data);
    res.status(201).json(expense);
  })
);

// PUT /api/expenses/:id -> update one of MY expenses
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const { data, messages } = Expense.validate(pickExpenseFields(req.body || {}), { partial: true });
    if (messages.length > 0) {
      return res.status(400).json({ error: 'Validation failed', messages });
    }

    const expense =
      Object.keys(data).length === 0
        ? await Expense.findOne(req.params.id, req.user._id)
        : await Expense.update(req.params.id, req.user._id, data);

    if (!expense) throw httpError(404, 'Expense not found');
    res.json(expense);
  })
);

// DELETE /api/expenses/:id -> delete one of MY expenses
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = await Expense.remove(req.params.id, req.user._id);
    if (!id) throw httpError(404, 'Expense not found');
    res.json({ message: 'Expense deleted', id });
  })
);

module.exports = router;