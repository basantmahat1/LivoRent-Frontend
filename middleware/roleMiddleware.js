const roleMiddleware = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    // Allow if either the base role or the active_role matches allowed roles
    const baseRole = req.user.role;
    const activeRole = req.user.active_role;
    const allowed = (baseRole && allowedRoles.includes(baseRole)) || (activeRole && allowedRoles.includes(activeRole));
    if (!allowed) {
      console.warn('Role middleware: access denied', { user: req.user, allowedRoles, baseRole, activeRole });
      return res.status(403).json({ message: 'Insufficient permissions' });
    }

    next();
  };
};

module.exports = roleMiddleware;