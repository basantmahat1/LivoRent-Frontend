const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/env');

// Enhanced auth middleware: verify token and attach full user record (including active_role)
const authMiddleware = async (req, res, next) => {
  // Get token from Authorization header
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Access token required' });
  }

  const token = authHeader.split(' ')[1];

  try {
    // Verify token
    const decoded = jwt.verify(token, JWT_SECRET);

    // Attach basic token payload
    req.user = decoded;

    // Load full user from DB to get active_role and latest fields
    try {
      const User = require('../models/userModel');
      const fullUser = await User.findById(decoded.id);
      if (fullUser) {
        // merge useful fields, keep id and role from token but prioritize DB active_role
        req.user.active_role = fullUser.active_role;
        req.user.is_owner = fullUser.is_owner;
        req.user.owner_status = fullUser.owner_status;
      }
    } catch (dbErr) {
      // If DB lookup fails, continue with decoded token (best-effort)
      console.warn('Auth middleware: failed to load full user record', dbErr);
    }

    // Normalize id to number for consistent comparisons
    if (req.user.id && typeof req.user.id === 'string') {
      const asNum = Number(req.user.id);
      if (!Number.isNaN(asNum)) req.user.id = asNum;
    }

    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

module.exports = authMiddleware;