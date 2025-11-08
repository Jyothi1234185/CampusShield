const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const pool = require('../database/config');
const { isGuest } = require('../middleware/auth');

// Home/Landing page
router.get('/', (req, res) => {
  if (req.session.user) {
    if (req.session.user.role === 'admin') {
      return res.redirect('/admin/dashboard');
    } else {
      return res.redirect('/student/dashboard');
    }
  }
  res.render('landing');
});

// Login page
router.get('/login', isGuest, (req, res) => {
  res.render('login');
});

// Login handler
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  
  try {
    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1',
      [email]
    );
    
    if (result.rows.length === 0) {
      req.session.error = 'Invalid email or password';
      return res.redirect('/login');
    }
    
    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password);
    
    if (!validPassword) {
      req.session.error = 'Invalid email or password';
      return res.redirect('/login');
    }
    
    // Set session
    req.session.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department
    };
    
    req.session.success = `Welcome back, ${user.name}!`;
    
    // Redirect based on role
    if (user.role === 'admin') {
      res.redirect('/admin/dashboard');
    } else {
      res.redirect('/student/dashboard');
    }
    
  } catch (error) {
    console.error('Login error:', error);
    req.session.error = 'An error occurred during login';
    res.redirect('/login');
  }
});

// Register page
router.get('/register', isGuest, (req, res) => {
  res.render('register');
});

// Register handler
router.post('/register', async (req, res) => {
  const { name, email, password, student_id, department, year, phone } = req.body;
  
  try {
    // Check if user already exists
    const existingUser = await pool.query(
      'SELECT * FROM users WHERE email = $1 OR student_id = $2',
      [email, student_id]
    );
    
    if (existingUser.rows.length > 0) {
      req.session.error = 'Email or Student ID already registered';
      return res.redirect('/register');
    }
    
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    
    // Insert new user
    const result = await pool.query(
      `INSERT INTO users (name, email, password, student_id, department, year, phone, role)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, name, email, role, department`,
      [name, email, hashedPassword, student_id, department, parseInt(year), phone, 'student']
    );
    
    const newUser = result.rows[0];
    
    // Set session
    req.session.user = {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
      department: newUser.department
    };
    
    req.session.success = 'Registration successful! Welcome to the portal.';
    res.redirect('/student/dashboard');
    
  } catch (error) {
    console.error('Registration error:', error);
    req.session.error = 'An error occurred during registration';
    res.redirect('/register');
  }
});

// Logout
router.get('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error('Logout error:', err);
    }
    res.redirect('/');
  });
});

module.exports = router;
