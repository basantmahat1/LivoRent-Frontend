const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/userModel');
const { JWT_SECRET, JWT_REFRESH_SECRET } = require('../config/env');

const AuthService = {
  // Tenant/Owner Signup
  signup: async (userData) => {
    // Check if email already exists
    const emailExists = await User.emailExists(userData.email);
    if (emailExists) {
      throw new Error('Email already registered');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(userData.password, 10);

    // Create user
    // Force signup role to tenant for standard registrations (permanent role)
    const signupRole = 'tenant';

    const userId = await User.create({
      name: userData.name,
      email: userData.email,
      password: hashedPassword,
      role: signupRole,
      initial_intent: userData.initial_intent || 'tenant',
      phone: userData.phone
    });

    return { id: userId, name: userData.name, email: userData.email, role: signupRole };
  },

  // Tenant/Owner Login
  login: async (email, password) => {
    const user = await User.findByEmail(email);
    
    if (!user || !user.is_active) {
      throw new Error('Invalid credentials');
    }

    // Verify password
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      throw new Error('Invalid credentials');
    }

    // Determine default active_role on login:
    // - If user is approved owner and their initial intent was 'owner', set active_role='owner'
    // - Otherwise default to 'tenant'
    let defaultActive = 'tenant';
    if (user.is_owner && user.owner_status === 'approved' && user.initial_intent === 'owner') {
      defaultActive = 'owner';
    }
    await User.updateActiveRole(user.id, defaultActive);
    user.active_role = defaultActive; // Update in memory for this response

    // Generate tokens with role (permanent role) not active_role
    const accessToken = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '15m' }
    );

    const refreshToken = jwt.sign(
      { id: user.id },
      JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    // Save refresh token
    await User.saveRefreshToken(user.id, refreshToken);

    // Remove password from response, keep is_owner and owner_status for approval check
    const { password: _, refresh_token: __, ...userWithoutSensitive } = user;

    return {
      user: userWithoutSensitive,
      accessToken,
      refreshToken
    };
  },

  // Admin Login (separate for security)
  adminLogin: async (email, password) => {
    const user = await User.findByEmail(email);
    
    if (!user || user.role !== 'admin') {
      throw new Error('Invalid admin credentials');
    }

    // Verify password
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      throw new Error('Invalid admin credentials');
    }

    // Generate tokens
    const accessToken = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '15m' }
    );

    const refreshToken = jwt.sign(
      { id: user.id },
      JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    // Save refresh token
    await User.saveRefreshToken(user.id, refreshToken);

    // Remove password from response
    const { password: _, refresh_token: __, ...userWithoutSensitive } = user;

    return {
      user: userWithoutSensitive,
      accessToken,
      refreshToken
    };
  },

  // Refresh Access Token
  refreshToken: async (refreshToken) => {
    if (!refreshToken) {
      throw new Error('Refresh token required');
    }

    // Find user by refresh token
    const user = await User.findByRefreshToken(refreshToken);
    if (!user) {
      throw new Error('Invalid refresh token');
    }

    // Verify refresh token
    jwt.verify(refreshToken, JWT_REFRESH_SECRET);

    // Generate new access token
    const newAccessToken = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '15m' }
    );

    return { accessToken: newAccessToken };
  },

  // Get user profile
  getProfile: async (userId) => {
    const user = await User.findById(userId);
    if (!user) {
      throw new Error('User not found');
    }
    return user;
  },

  // Logout (clear refresh token)
  logout: async (userId) => {
    await User.saveRefreshToken(userId, null);
    return true;
  },

  changePassword: async ({ userId, oldPassword, newPassword }) => {
    const user = await User.findUserWithPasswordById(userId); // Use new function
    if (!user) {
      throw new Error('User not found');
    }

    const isMatch = await bcrypt.compare(oldPassword, user.password);
    if (!isMatch) {
      throw new Error('Incorrect old password');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await User.updatePassword(userId, hashedPassword);
  }
};

module.exports = AuthService;