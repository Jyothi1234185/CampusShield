const express = require('express');
const router = express.Router();
const pool = require('../database/config');
const { isAdmin } = require('../middleware/auth');

// Admin dashboard
router.get('/dashboard', isAdmin, async (req, res) => {
  try {
    // Get overall statistics
    const stats = await pool.query(`
      SELECT 
        COUNT(*) as total,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
        COUNT(CASE WHEN status = 'under_review' THEN 1 END) as under_review,
        COUNT(CASE WHEN status = 'investigating' THEN 1 END) as investigating,
        COUNT(CASE WHEN status = 'resolved' THEN 1 END) as resolved,
        COUNT(CASE WHEN status = 'rejected' THEN 1 END) as rejected,
        COUNT(CASE WHEN is_anonymous = true THEN 1 END) as anonymous,
        COUNT(CASE WHEN severity = 'critical' THEN 1 END) as critical,
        COUNT(CASE WHEN severity = 'high' THEN 1 END) as high_severity
      FROM complaints
    `);
    
    // Get recent complaints
    const recentComplaints = await pool.query(`
      SELECT 
        c.*,
        u.name as user_name,
        u.student_id,
        a.name as assigned_to_name
      FROM complaints c
      LEFT JOIN users u ON c.user_id = u.id
      LEFT JOIN users a ON c.assigned_to = a.id
      ORDER BY c.created_at DESC
      LIMIT 10
    `);
    
    // Get department-wise statistics
    const deptStats = await pool.query(`
      SELECT 
        department,
        COUNT(*) as count
      FROM complaints
      GROUP BY department
      ORDER BY count DESC
    `);
    
    res.render('admin/dashboard', {
      stats: stats.rows[0],
      recentComplaints: recentComplaints.rows,
      deptStats: deptStats.rows
    });
    
  } catch (error) {
    console.error('Admin dashboard error:', error);
    req.session.error = 'Error loading dashboard';
    res.redirect('/');
  }
});

// All complaints page
router.get('/complaints', isAdmin, async (req, res) => {
  try {
    const { status, department, severity, search } = req.query;
    
    let query = `
      SELECT 
        c.*,
        u.name as user_name,
        u.student_id,
        a.name as assigned_to_name
      FROM complaints c
      LEFT JOIN users u ON c.user_id = u.id
      LEFT JOIN users a ON c.assigned_to = a.id
      WHERE 1=1
    `;
    const params = [];
    let paramCount = 1;
    
    if (status) {
      query += ` AND c.status = $${paramCount}`;
      params.push(status);
      paramCount++;
    }
    
    if (department) {
      query += ` AND c.department = $${paramCount}`;
      params.push(department);
      paramCount++;
    }
    
    if (severity) {
      query += ` AND c.severity = $${paramCount}`;
      params.push(severity);
      paramCount++;
    }
    
    if (search) {
      query += ` AND (c.title ILIKE $${paramCount} OR c.description ILIKE $${paramCount})`;
      params.push(`%${search}%`);
      paramCount++;
    }
    
    query += ` ORDER BY c.created_at DESC`;
    
    const complaints = await pool.query(query, params);
    
    // Get unique departments for filter
    const departments = await pool.query(`
      SELECT DISTINCT department FROM complaints ORDER BY department
    `);
    
    res.render('admin/complaints', {
      complaints: complaints.rows,
      departments: departments.rows,
      filters: { status, department, severity, search }
    });
    
  } catch (error) {
    console.error('Admin complaints error:', error);
    req.session.error = 'Error loading complaints';
    res.redirect('/admin/dashboard');
  }
});

// View single complaint
router.get('/complaint/:id', isAdmin, async (req, res) => {
  try {
    const complaintId = req.params.id;
    
    // Get complaint details
    const complaint = await pool.query(`
      SELECT 
        c.*,
        u.name as user_name,
        u.email as user_email,
        u.student_id,
        u.phone as user_phone,
        a.name as assigned_to_name
      FROM complaints c
      LEFT JOIN users u ON c.user_id = u.id
      LEFT JOIN users a ON c.assigned_to = a.id
      WHERE c.complaint_id = $1
    `, [complaintId]);
    
    if (complaint.rows.length === 0) {
      req.session.error = 'Complaint not found';
      return res.redirect('/admin/complaints');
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
    
    // Get all admins for assignment
    const admins = await pool.query(`
      SELECT id, name FROM users WHERE role = 'admin' ORDER BY name
    `);
    
    res.render('admin/complaint-detail', {
      complaint: complaint.rows[0],
      tracking: tracking.rows,
      admins: admins.rows
    });
    
  } catch (error) {
    console.error('Complaint detail error:', error);
    req.session.error = 'Error loading complaint details';
    res.redirect('/admin/complaints');
  }
});

// Update complaint status
router.post('/complaint/:id/update', isAdmin, async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const complaintId = req.params.id;
    const { status, priority, assigned_to, admin_notes, resolution_details } = req.body;
    const adminId = req.session.user.id;
    
    // Update complaint
    const updateFields = [];
    const params = [];
    let paramCount = 1;
    
    if (status) {
      updateFields.push(`status = $${paramCount}`);
      params.push(status);
      paramCount++;
    }
    
    if (priority) {
      updateFields.push(`priority = $${paramCount}`);
      params.push(priority);
      paramCount++;
    }
    
    if (assigned_to) {
      updateFields.push(`assigned_to = $${paramCount}`);
      params.push(assigned_to === '' ? null : assigned_to);
      paramCount++;
    }
    
    if (admin_notes) {
      updateFields.push(`admin_notes = $${paramCount}`);
      params.push(admin_notes);
      paramCount++;
    }
    
    if (resolution_details) {
      updateFields.push(`resolution_details = $${paramCount}`);
      params.push(resolution_details);
      paramCount++;
    }
    
    if (status === 'resolved') {
      updateFields.push(`resolved_at = CURRENT_TIMESTAMP`);
    }
    
    if (updateFields.length > 0) {
      params.push(complaintId);
      const updateQuery = `
        UPDATE complaints 
        SET ${updateFields.join(', ')}
        WHERE complaint_id = $${paramCount}
        RETURNING id
      `;
      
      const result = await client.query(updateQuery, params);
      
      // Add to tracking history
      if (status) {
        await client.query(`
          INSERT INTO complaint_tracking (complaint_id, status, changed_by, notes)
          VALUES ($1, $2, $3, $4)
        `, [result.rows[0].id, status, adminId, admin_notes || 'Status updated']);
      }
    }
    
    await client.query('COMMIT');
    req.session.success = 'Complaint updated successfully';
    res.redirect(`/admin/complaint/${complaintId}`);
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Update complaint error:', error);
    req.session.error = 'Error updating complaint';
    res.redirect(`/admin/complaint/${req.params.id}`);
  } finally {
    client.release();
  }
});

// Analytics page
router.get('/analytics', isAdmin, (req, res) => {
  res.render('admin/analytics');
});

module.exports = router;
