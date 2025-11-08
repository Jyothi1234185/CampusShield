const express = require('express');
const router = express.Router();
const pool = require('../database/config');
const { v4: uuidv4 } = require('uuid');
const { sendComplaintNotification } = require('../utils/emailService');

// Anonymous complaint page
router.get('/anonymous', (req, res) => {
  res.render('anonymous-complaint');
});

// Submit anonymous complaint
router.post('/anonymous', async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const {
      anonymous_name,
      incident_date,
      incident_time,
      location,
      department,
      title,
      description,
      severity,
      accused_name,
      accused_department,
      accused_year,
      witnesses
    } = req.body;
    
    // Generate unique complaint ID
    const complaintId = 'ARC-' + uuidv4().substring(0, 8).toUpperCase();
    
    // Insert complaint
    const result = await client.query(`
      INSERT INTO complaints (
        complaint_id, is_anonymous, anonymous_name,
        incident_date, incident_time, location, department,
        title, description, severity,
        accused_name, accused_department, accused_year, witnesses,
        status, priority
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING id, complaint_id
    `, [
      complaintId, true, anonymous_name || 'Anonymous',
      incident_date, incident_time || null, location, department,
      title, description, severity || 'medium',
      accused_name || null, accused_department || null, accused_year || null, witnesses || null,
      'pending', 'normal'
    ]);
    
    const newComplaint = result.rows[0];
    
    // Add initial tracking entry
    await client.query(`
      INSERT INTO complaint_tracking (complaint_id, status, notes)
      VALUES ($1, $2, $3)
    `, [newComplaint.id, 'pending', 'Complaint submitted anonymously']);
    
    await client.query('COMMIT');
    
    // Send email notification to admins
    sendComplaintNotification({
      complaint_id: newComplaint.complaint_id,
      title: title,
      severity: severity || 'medium',
      location: location,
      department: department,
      is_anonymous: true,
      student_name: null
    }).catch(err => console.error('Email notification failed:', err));
    
    // Redirect to tracking page with complaint ID
    res.render('complaint-submitted', {
      complaintId: newComplaint.complaint_id,
      isAnonymous: true
    });
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Anonymous complaint error:', error);
    req.session.error = 'Error submitting complaint';
    res.redirect('/complaints/anonymous');
  } finally {
    client.release();
  }
});

// Submit complaint (authenticated)
router.post('/submit', async (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const {
      incident_date,
      incident_time,
      location,
      department,
      title,
      description,
      severity,
      accused_name,
      accused_department,
      accused_year,
      witnesses
    } = req.body;
    
    const userId = req.session.user.id;
    
    // Generate unique complaint ID
    const complaintId = 'ARC-' + uuidv4().substring(0, 8).toUpperCase();
    
    // Insert complaint
    const result = await client.query(`
      INSERT INTO complaints (
        complaint_id, user_id, is_anonymous,
        incident_date, incident_time, location, department,
        title, description, severity,
        accused_name, accused_department, accused_year, witnesses,
        status, priority
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING id, complaint_id
    `, [
      complaintId, userId, false,
      incident_date, incident_time || null, location, department,
      title, description, severity || 'medium',
      accused_name || null, accused_department || null, accused_year || null, witnesses || null,
      'pending', 'normal'
    ]);
    
    const newComplaint = result.rows[0];
    
    // Add initial tracking entry
    await client.query(`
      INSERT INTO complaint_tracking (complaint_id, status, notes)
      VALUES ($1, $2, $3)
    `, [newComplaint.id, 'pending', 'Complaint submitted']);
    
    await client.query('COMMIT');
    
    // Send email notification to admins
    sendComplaintNotification({
      complaint_id: newComplaint.complaint_id,
      title: title,
      severity: severity || 'medium',
      location: location,
      department: department,
      is_anonymous: false,
      student_name: req.session.user.name
    }).catch(err => console.error('Email notification failed:', err));
    
    req.session.success = 'Complaint submitted successfully';
    res.redirect('/student/dashboard');
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Submit complaint error:', error);
    res.status(500).json({ error: 'Error submitting complaint' });
  } finally {
    client.release();
  }
});

// Track anonymous complaint
router.get('/track', (req, res) => {
  res.render('track-anonymous');
});

// Track anonymous complaint by ID
router.post('/track', async (req, res) => {
  try {
    let { complaint_id } = req.body;
    
    // Ensure uppercase and trim whitespace
    complaint_id = complaint_id.toUpperCase().trim();
    
    console.log('Tracking complaint ID:', complaint_id);
    
    // Get complaint details
    const complaint = await pool.query(`
      SELECT 
        complaint_id,
        title,
        status,
        severity,
        location,
        department,
        created_at,
        updated_at,
        incident_date
      FROM complaints
      WHERE complaint_id = $1 AND is_anonymous = true
    `, [complaint_id]);
    
    console.log('Found complaints:', complaint.rows.length);
    
    if (complaint.rows.length === 0) {
      req.session.error = `Complaint ID "${complaint_id}" not found. Please check the ID and try again.`;
      return res.redirect('/complaints/track');
    }
    
    // Get tracking history
    const tracking = await pool.query(`
      SELECT 
        status,
        notes,
        created_at
      FROM complaint_tracking
      WHERE complaint_id = (SELECT id FROM complaints WHERE complaint_id = $1)
      ORDER BY created_at DESC
    `, [complaint_id]);
    
    res.render('anonymous-status', {
      complaint: complaint.rows[0],
      tracking: tracking.rows
    });
    
  } catch (error) {
    console.error('Track complaint error:', error);
    req.session.error = 'Error tracking complaint';
    res.redirect('/complaints/track');
  }
});

module.exports = router;
