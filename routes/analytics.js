const express = require('express');
const router = express.Router();
const pool = require('../database/config');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

// Get complaints by department (for pie chart)
router.get('/department-stats', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        department,
        COUNT(*) as count
      FROM complaints
      GROUP BY department
      ORDER BY count DESC
    `);
    
    res.json(result.rows);
  } catch (error) {
    console.error('Department stats error:', error);
    res.status(500).json({ error: 'Error fetching department statistics' });
  }
});

// Get complaints over time (for line chart)
router.get('/timeline-stats', async (req, res) => {
  try {
    const { period = '30' } = req.query;
    
    const result = await pool.query(`
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as count
      FROM complaints
      WHERE created_at >= CURRENT_DATE - INTERVAL '${parseInt(period)} days'
      GROUP BY DATE(created_at)
      ORDER BY date
    `);
    
    res.json(result.rows);
  } catch (error) {
    console.error('Timeline stats error:', error);
    res.status(500).json({ error: 'Error fetching timeline statistics' });
  }
});

// Get status distribution
router.get('/status-stats', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        status,
        COUNT(*) as count
      FROM complaints
      GROUP BY status
      ORDER BY count DESC
    `);
    
    res.json(result.rows);
  } catch (error) {
    console.error('Status stats error:', error);
    res.status(500).json({ error: 'Error fetching status statistics' });
  }
});

// Get severity distribution
router.get('/severity-stats', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        severity,
        COUNT(*) as count
      FROM complaints
      GROUP BY severity
      ORDER BY 
        CASE severity
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
        END
    `);
    
    res.json(result.rows);
  } catch (error) {
    console.error('Severity stats error:', error);
    res.status(500).json({ error: 'Error fetching severity statistics' });
  }
});

// Get hotspot data (location-based heatmap)
router.get('/hotspot-stats', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        location,
        COUNT(*) as count
      FROM complaints
      GROUP BY location
      ORDER BY count DESC
      LIMIT 20
    `);
    
    res.json(result.rows);
  } catch (error) {
    console.error('Hotspot stats error:', error);
    res.status(500).json({ error: 'Error fetching hotspot statistics' });
  }
});

// Get daily complaints for heatmap calendar
router.get('/daily-heatmap', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as count
      FROM complaints
      WHERE created_at >= CURRENT_DATE - INTERVAL '90 days'
      GROUP BY DATE(created_at)
      ORDER BY date
    `);
    
    res.json(result.rows);
  } catch (error) {
    console.error('Daily heatmap error:', error);
    res.status(500).json({ error: 'Error fetching daily heatmap data' });
  }
});

// Generate PDF Report
router.get('/generate-report', async (req, res) => {
  try {
    const { start_date, end_date, department } = req.query;
    
    // Build query with filters
    let query = `
      SELECT 
        c.*,
        u.name as user_name,
        u.student_id
      FROM complaints c
      LEFT JOIN users u ON c.user_id = u.id
      WHERE 1=1
    `;
    const params = [];
    let paramCount = 1;
    
    if (start_date) {
      query += ` AND c.created_at >= $${paramCount}`;
      params.push(start_date);
      paramCount++;
    }
    
    if (end_date) {
      query += ` AND c.created_at <= $${paramCount}`;
      params.push(end_date + ' 23:59:59');
      paramCount++;
    }
    
    if (department && department !== 'all') {
      query += ` AND c.department = $${paramCount}`;
      params.push(department);
      paramCount++;
    }
    
    query += ` ORDER BY c.created_at DESC`;
    
    const complaints = await pool.query(query, params);
    
    // Get statistics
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
      FROM complaints c
      WHERE 1=1
      ${start_date ? `AND c.created_at >= '${start_date}'` : ''}
      ${end_date ? `AND c.created_at <= '${end_date} 23:59:59'` : ''}
      ${department && department !== 'all' ? `AND c.department = '${department}'` : ''}
    `);
    
    // Create PDF
    const doc = new PDFDocument({ margin: 50 });
    const filename = `report-${Date.now()}.pdf`;
    const reportsDir = path.join(__dirname, '..', 'reports');
    
    // Create reports directory if it doesn't exist
    if (!fs.existsSync(reportsDir)) {
      fs.mkdirSync(reportsDir);
    }
    
    const filepath = path.join(reportsDir, filename);
    const writeStream = fs.createWriteStream(filepath);
    doc.pipe(writeStream);
    
    // PDF Header
    doc.fontSize(24).text('Anti-Ragging Complaint Report', { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(`Generated on: ${new Date().toLocaleDateString()}`, { align: 'center' });
    
    if (start_date || end_date) {
      doc.text(`Period: ${start_date || 'Beginning'} to ${end_date || 'Present'}`, { align: 'center' });
    }
    
    if (department && department !== 'all') {
      doc.text(`Department: ${department}`, { align: 'center' });
    }
    
    doc.moveDown(2);
    
    // Statistics Section
    doc.fontSize(16).text('Summary Statistics', { underline: true });
    doc.moveDown();
    doc.fontSize(12);
    
    const statsData = stats.rows[0];
    doc.text(`Total Complaints: ${statsData.total}`);
    doc.text(`Pending: ${statsData.pending}`);
    doc.text(`Under Review: ${statsData.under_review}`);
    doc.text(`Investigating: ${statsData.investigating}`);
    doc.text(`Resolved: ${statsData.resolved}`);
    doc.text(`Rejected: ${statsData.rejected}`);
    doc.text(`Anonymous: ${statsData.anonymous}`);
    doc.text(`Critical Severity: ${statsData.critical}`);
    doc.text(`High Severity: ${statsData.high_severity}`);
    
    doc.moveDown(2);
    
    // Complaints Details
    doc.fontSize(16).text('Complaint Details', { underline: true });
    doc.moveDown();
    
    complaints.rows.forEach((complaint, index) => {
      if (doc.y > 700) {
        doc.addPage();
      }
      
      doc.fontSize(14).text(`${index + 1}. ${complaint.title}`, { underline: true });
      doc.fontSize(10);
      doc.text(`Complaint ID: ${complaint.complaint_id}`);
      doc.text(`Status: ${complaint.status.toUpperCase()}`);
      doc.text(`Severity: ${complaint.severity.toUpperCase()}`);
      doc.text(`Department: ${complaint.department}`);
      doc.text(`Location: ${complaint.location}`);
      doc.text(`Date: ${new Date(complaint.incident_date).toLocaleDateString()}`);
      
      if (complaint.user_name) {
        doc.text(`Reported By: ${complaint.user_name} (${complaint.student_id})`);
      } else {
        doc.text(`Reported By: Anonymous`);
      }
      
      doc.text(`Submitted On: ${new Date(complaint.created_at).toLocaleString()}`);
      doc.moveDown();
      
      doc.fontSize(10).text(`Description: ${complaint.description.substring(0, 200)}${complaint.description.length > 200 ? '...' : ''}`);
      
      if (complaint.accused_name) {
        doc.text(`Accused: ${complaint.accused_name} (${complaint.accused_department || 'N/A'})`);
      }
      
      if (complaint.resolution_details) {
        doc.text(`Resolution: ${complaint.resolution_details}`);
      }
      
      doc.moveDown(1.5);
    });
    
    // Footer
    doc.fontSize(8).text(
      'This is a confidential document. Handle with care.',
      50,
      doc.page.height - 50,
      { align: 'center' }
    );
    
    doc.end();
    
    writeStream.on('finish', () => {
      res.download(filepath, filename, (err) => {
        if (err) {
          console.error('Download error:', err);
        }
        // Delete file after download
        fs.unlink(filepath, (unlinkErr) => {
          if (unlinkErr) console.error('Error deleting file:', unlinkErr);
        });
      });
    });
    
  } catch (error) {
    console.error('Generate report error:', error);
    res.status(500).json({ error: 'Error generating report' });
  }
});

module.exports = router;
