const express = require('express');
const router = express.Router();
const pool = require('../database/config');
const { isStudent } = require('../middleware/auth');

// Student dashboard
router.get('/dashboard', isStudent, async (req, res) => {
  try {
    const userId = req.session.user.id;
    
    // Get complaint statistics for the user
    const stats = await pool.query(`
      SELECT 
        COUNT(*) as total,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
        COUNT(CASE WHEN status = 'under_review' OR status = 'investigating' THEN 1 END) as in_progress,
        COUNT(CASE WHEN status = 'resolved' THEN 1 END) as resolved,
        COUNT(CASE WHEN status = 'rejected' THEN 1 END) as rejected
      FROM complaints
      WHERE user_id = $1
    `, [userId]);
    
    // Get recent complaints
    const complaints = await pool.query(`
      SELECT 
        complaint_id,
        title,
        status,
        severity,
        created_at,
        location,
        department
      FROM complaints
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT 10
    `, [userId]);
    
    res.render('student/dashboard', {
      stats: stats.rows[0],
      complaints: complaints.rows
    });
    
  } catch (error) {
    console.error('Dashboard error:', error);
    req.session.error = 'Error loading dashboard';
    res.redirect('/');
  }
});

// File complaint page
router.get('/file-complaint', isStudent, (req, res) => {
  res.render('student/file-complaint');
});

// Track complaints page
router.get('/track-complaints', isStudent, async (req, res) => {
  try {
    const userId = req.session.user.id;
    
    const complaints = await pool.query(`
      SELECT 
        c.*,
        u.name as assigned_to_name
      FROM complaints c
      LEFT JOIN users u ON c.assigned_to = u.id
      WHERE c.user_id = $1
      ORDER BY c.created_at DESC
    `, [userId]);
    
    res.render('student/track-complaints', {
      complaints: complaints.rows
    });
    
  } catch (error) {
    console.error('Track complaints error:', error);
    req.session.error = 'Error loading complaints';
    res.redirect('/student/dashboard');
  }
});

// View single complaint
router.get('/complaint/:id', isStudent, async (req, res) => {
  try {
    const userId = req.session.user.id;
    const complaintId = req.params.id;
    
    // Get complaint details
    const complaint = await pool.query(`
      SELECT 
        c.*,
        u.name as assigned_to_name
      FROM complaints c
      LEFT JOIN users u ON c.assigned_to = u.id
      WHERE c.complaint_id = $1 AND c.user_id = $2
    `, [complaintId, userId]);
    
    if (complaint.rows.length === 0) {
      req.session.error = 'Complaint not found';
      return res.redirect('/student/track-complaints');
    }
    
    // Get tracking history
    const tracking = await pool.query(`
      SELECT 
        ct.*,
        u.name as changed_by_name
      FROM complaint_tracking ct
      LEFT JOIN users u ON ct.changed_by = u.id
      WHERE ct.complaint_id = (SELECT id FROM complaints WHERE complaint_id = $1)
      ORDER BY ct.created_at DESC
    `, [complaintId]);
    
    res.render('student/complaint-detail', {
      complaint: complaint.rows[0],
      tracking: tracking.rows
    });
    
  } catch (error) {
    console.error('Complaint detail error:', error);
    req.session.error = 'Error loading complaint details';
    res.redirect('/student/track-complaints');
  }
});

module.exports = router;
