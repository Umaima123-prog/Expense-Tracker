// middleware/auth.js
// Protects routes: reads "Authorization: Bearer <token>", verifies it,
// loads the user from PostgreSQL and puts it on req.user.
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const httpError = require('./httpError');

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
      return next(httpError(401, 'Not logged in: missing token'));
    }

    // Throws TokenExpiredError / JsonWebTokenError, turned into 401 by errorHandler.js
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });

    const user = await User.findById(payload.sub);
    if (!user) {
      return next(httpError(401, 'The user for this token no longer exists'));
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = requireAuth;