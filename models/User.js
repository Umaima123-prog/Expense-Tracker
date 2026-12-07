// models/User.js
// Data access for users (PostgreSQL). Passwords are NEVER stored as plain text:
// they are hashed with bcrypt before they reach the database.
const bcrypt = require('bcrypt');
const pool = require('../database');

const SALT_ROUNDS = 10;
const ID_REGEX = /^[1-9]\d{0,17}$/;

// Same JSON shape the old Mongoose documents had (routes use _id).
function toUser(row) {
  return {
    _id: String(row.id),
    email: row.email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const User = {
  async create({ email, password }) {
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const result = await pool.query(
      `INSERT INTO users (email, password_hash)
       VALUES ($1, $2)
       RETURNING id, email, created_at, updated_at`,
      [email.trim().toLowerCase(), passwordHash]
    );
    return toUser(result.rows[0]);
  },

  // Without the password hash
  async findByEmail(email) {
    const result = await pool.query(
      `SELECT id, email, created_at, updated_at FROM users WHERE email = $1`,
      [email.trim().toLowerCase()]
    );
    return result.rows[0] ? toUser(result.rows[0]) : null;
  },

  // Includes passwordHash: only for login
  async findByEmailWithPassword(email) {
    const result = await pool.query(
      `SELECT id, email, password_hash, created_at, updated_at FROM users WHERE email = $1`,
      [email.trim().toLowerCase()]
    );
    const row = result.rows[0];
    return row ? { ...toUser(row), passwordHash: row.password_hash } : null;
  },

  async findById(id) {
    if (typeof id !== 'string' && typeof id !== 'number') return null;
    const strId = String(id);
    if (!ID_REGEX.test(strId)) return null;
    const result = await pool.query(
      `SELECT id, email, created_at, updated_at FROM users WHERE id = $1`,
      [strId]
    );
    return result.rows[0] ? toUser(result.rows[0]) : null;
  },

  comparePassword(plainPassword, hashedPassword) {
    return bcrypt.compare(plainPassword, hashedPassword);
  },
};

module.exports = User;
