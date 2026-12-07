// routes/auth.js
// Register and login. Mounted in app.js at "/api/auth".
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../middleware/httpError');

const router = express.Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// One generic message for EVERY login failure, so attackers can't learn
// which emails have accounts.
const LOGIN_FAILED = 'Invalid email or password';

function validateCredentials(email, password) {
  const messages = [];
  if (typeof email !== 'string' || email.trim() === '') {
    messages.push('Email is required');
  } else if (!EMAIL_REGEX.test(email.trim())) {
    messages.push('Please enter a valid email address');
  }
  if (typeof password !== 'string' || password === '') {
    messages.push('Password is required');
  } else if (password.length < 6) {
    messages.push('Password must be at least 6 characters');
  }
  return messages;
}

// Never send the password hash to the browser
function publicUser(user) {
  return { id: user._id, email: user.email };
}

// ---------- POST /api/auth/register ----------
router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};

    const messages = validateCredentials(email, password);
    if (messages.length > 0) {
      return res.status(400).json({ error: 'Validation failed', messages });
    }

    // Friendly check. (If two requests arrive at the same moment, the unique
    // index still stops the duplicate and errorHandler turns it into a 409.)
    const existing = await User.findByEmail(email);
    if (existing) throw httpError(409, 'Email already registered');

    const user = await User.create({ email, password });
    res.status(201).json({ user: publicUser(user) });
  })
);

// ---------- POST /api/auth/login ----------
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};

    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      throw httpError(401, LOGIN_FAILED);
    }

    const user = await User.findByEmailWithPassword(email);

    if (!user || !(await User.comparePassword(password, user.passwordHash))) {
      throw httpError(401, LOGIN_FAILED);
    }

    // The payload only holds the user id ("sub"). Never put secrets in a token.
    const token = jwt.sign({ sub: user._id }, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '1d',
    });

    res.json({ token, user: publicUser(user) });
  })
);

module.exports = router;