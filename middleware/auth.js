// Authentication middleware

function isAuthenticated(req, res, next) {
  if (req.session.user) {
    return next();
  }
  req.session.error = 'Please log in to access this page';
  res.redirect('/login');
}

function isStudent(req, res, next) {
  if (req.session.user && req.session.user.role === 'student') {
    return next();
  }
  req.session.error = 'Access denied. Students only.';
  res.redirect('/');
}

function isAdmin(req, res, next) {
  if (req.session.user && req.session.user.role === 'admin') {
    return next();
  }
  req.session.error = 'Access denied. Admins only.';
  res.redirect('/');
}

function isGuest(req, res, next) {
  if (!req.session.user) {
    return next();
  }
  // Redirect to appropriate dashboard
  if (req.session.user.role === 'admin') {
    res.redirect('/admin/dashboard');
  } else {
    res.redirect('/student/dashboard');
  }
}

module.exports = {
  isAuthenticated,
  isStudent,
  isAdmin,
  isGuest
};
