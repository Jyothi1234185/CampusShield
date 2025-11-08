const nodemailer = require('nodemailer');
const pool = require('../database/config');

// Create email transporter
const createTransporter = () => {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD
    }
  });
};

// Get all admin emails
async function getAdminEmails() {
  try {
    const result = await pool.query(
      "SELECT email FROM users WHERE role = 'admin'"
    );
    return result.rows.map(row => row.email);
  } catch (error) {
    console.error('Error fetching admin emails:', error);
    return [];
  }
}

// Send complaint notification to admins
async function sendComplaintNotification(complaintData) {
  try {
    // Check if email is configured
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
      console.log('⚠️  Email notifications not configured. Add EMAIL_USER and EMAIL_PASSWORD to .env file.');
      return;
    }
    
    // Get admin emails
    const adminEmails = await getAdminEmails();
    
    if (adminEmails.length === 0) {
      console.log('No admin emails found');
      return;
    }

    const transporter = createTransporter();
    
    const { 
      complaint_id, 
      title, 
      severity, 
      location, 
      department, 
      is_anonymous,
      student_name 
    } = complaintData;

    const severityColors = {
      critical: '#dc2626',
      high: '#ea580c',
      medium: '#ca8a04',
      low: '#65a30d'
    };

    const severityColor = severityColors[severity] || '#6b7280';

    // Email HTML template
    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
          .content { background: #f9fafb; padding: 30px; border: 1px solid #e5e7eb; }
          .info-box { background: white; padding: 20px; margin: 15px 0; border-radius: 8px; border-left: 4px solid ${severityColor}; }
          .info-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #e5e7eb; }
          .info-row:last-child { border-bottom: none; }
          .label { font-weight: bold; color: #6b7280; }
          .value { color: #1f2937; }
          .severity-badge { display: inline-block; padding: 6px 12px; border-radius: 4px; font-weight: bold; color: white; background: ${severityColor}; text-transform: uppercase; font-size: 12px; }
          .button { display: inline-block; padding: 12px 24px; background: #667eea; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; }
          .footer { text-align: center; padding: 20px; color: #6b7280; font-size: 12px; }
          .urgent { background: #fef2f2; border-left-color: #dc2626; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 style="margin: 0;">🚨 New Complaint Submitted</h1>
            <p style="margin: 10px 0 0 0; opacity: 0.9;">Campus Shield Anti-Ragging System</p>
          </div>
          
          <div class="content">
            <div class="info-box ${severity === 'critical' || severity === 'high' ? 'urgent' : ''}">
              <h2 style="margin-top: 0; color: #1f2937;">${title}</h2>
              
              <div class="info-row">
                <span class="label">Complaint ID:</span>
                <span class="value"><strong>${complaint_id}</strong></span>
              </div>
              
              <div class="info-row">
                <span class="label">Severity:</span>
                <span class="severity-badge">${severity}</span>
              </div>
              
              <div class="info-row">
                <span class="label">Location:</span>
                <span class="value">${location}</span>
              </div>
              
              <div class="info-row">
                <span class="label">Department:</span>
                <span class="value">${department}</span>
              </div>
              
              <div class="info-row">
                <span class="label">Submitted By:</span>
                <span class="value">${is_anonymous ? '🔒 Anonymous' : student_name || 'Registered Student'}</span>
              </div>
              
              <div class="info-row">
                <span class="label">Status:</span>
                <span class="value" style="color: #ea580c;">⏳ Pending Review</span>
              </div>
            </div>
            
            ${severity === 'critical' || severity === 'high' ? 
              '<div style="background: #fef2f2; border: 1px solid #fca5a5; padding: 15px; border-radius: 6px; margin: 15px 0;"><strong style="color: #dc2626;">⚠️ URGENT:</strong> This complaint requires immediate attention due to its high severity.</div>' 
              : ''}
            
            <div style="margin-top: 20px; padding: 20px; background: #f0f9ff; border-left: 4px solid #3b82f6; border-radius: 6px;">
              <strong style="color: #1e40af; font-size: 16px;">📋 To Review This Complaint:</strong>
              <ol style="margin: 10px 0; padding-left: 20px; color: #1e3a8a;">
                <li>Log in to the <strong>Admin Dashboard</strong></li>
                <li>Go to <strong>All Complaints</strong> or view from the dashboard</li>
                <li>Search for Complaint ID: <strong>${complaint_id}</strong></li>
                <li>Review details, update status, and add notes</li>
              </ol>
            </div>
          </div>
          
          <div class="footer">
            <p>This is an automated notification from Campus Shield Anti-Ragging System.</p>
            <p>Please do not reply to this email. Log in to the admin dashboard to take action.</p>
            <p style="margin-top: 15px;">© 2025 Campus Shield. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    // Email options
    const mailOptions = {
      from: `"Campus Shield" <${process.env.EMAIL_USER}>`,
      to: adminEmails.join(', '),
      subject: `[${severity.toUpperCase()}] New Complaint: ${complaint_id}`,
      html: htmlContent
    };

    // Send email
    await transporter.sendMail(mailOptions);
    console.log(`✅ Notification email sent to ${adminEmails.length} admin(s) for complaint ${complaint_id}`);
    
  } catch (error) {
    console.error('❌ Error sending email notification:', error.message);
    // Don't throw error - complaint submission should still succeed even if email fails
  }
}

module.exports = {
  sendComplaintNotification
};
