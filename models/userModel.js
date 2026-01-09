const db = require('../config/db');

const User = {
  // Find user by email (with all fields for login)
  findByEmail: async (email) => {
    const [rows] = await db.query(
      'SELECT id, name, email, role, active_role, is_owner, owner_status, phone, profile_image, is_active, is_verified, initial_intent, password, refresh_token, created_at, updated_at FROM users WHERE email = ?',
      [email]
    );
    return rows[0];
  },

  // Find user by ID (without password for general profile access)
  findById: async (id) => {
    const [rows] = await db.query(
      'SELECT id, name, email, role, active_role, is_owner, owner_status, phone, profile_image, is_active, is_verified, initial_intent, created_at FROM users WHERE id = ?',
      [id]
    );
    return rows[0];
  },

  // Find user by ID (including password for authentication/password change)
  findUserWithPasswordById: async (id) => {
    const [rows] = await db.query(
      'SELECT id, name, email, role, is_active, password FROM users WHERE id = ?',
      [id]
    );
    return rows[0];
  },

  // Create new user
  create: async (userData) => {
    // Determine initial intent and owner_status
    const initial_intent = userData.initial_intent || 'tenant';
    const owner_status = initial_intent === 'owner' ? 'pending' : null;
    const is_owner = false;

    const [result] = await db.query(
      'INSERT INTO users (name, email, password, role, initial_intent, active_role, is_owner, owner_status, phone, profile_image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [userData.name, userData.email, userData.password, userData.role, initial_intent, 'tenant', is_owner, owner_status, userData.phone || null, userData.profile_image || null]
    );

    return result.insertId;
  },

  // Save refresh token
  saveRefreshToken: async (userId, refreshToken) => {
    await db.query(
      'UPDATE users SET refresh_token = ? WHERE id = ?',
      [refreshToken, userId]
    );
  },

  // Find user by refresh token
  findByRefreshToken: async (refreshToken) => {
    const [rows] = await db.query(
      'SELECT * FROM users WHERE refresh_token = ?',
      [refreshToken]
    );
    return rows[0];
  },

  // Check if email exists
  emailExists: async (email) => {
    const [rows] = await db.query(
      'SELECT id FROM users WHERE email = ?',
      [email]
    );
    return rows.length > 0;
  },

  updatePassword: async (userId, hashedPassword) => {
    await db.query(
      'UPDATE users SET password = ? WHERE id = ?',
      [hashedPassword, userId]
    );
  },

  // Update active role (tenant/owner/admin)
  updateActiveRole: async (userId, activeRole) => {
    await db.query(
      'UPDATE users SET active_role = ? WHERE id = ?',
      [activeRole, userId]
    );
  },

  // Update is_owner and owner_status (called when admin approves)
  approveAsOwner: async (userId) => {
    await db.query(
      'UPDATE users SET is_owner = TRUE, owner_status = ? WHERE id = ?',
      ['approved', userId]
    );
  }
};

module.exports = User;