const fs = require('fs');
const path = require('path');
const pool = require('./config');
const bcrypt = require('bcryptjs');

async function initializeDatabase() {
  const client = await pool.connect();
  
  try {
    console.log('Starting database initialization...');
    
    // Create tables manually instead of using schema.sql
    await client.query(`
      DROP TABLE IF EXISTS complaint_tracking CASCADE;
      DROP TABLE IF EXISTS complaints CASCADE;
      DROP TABLE IF EXISTS users CASCADE;
    `);
    console.log('✓ Dropped existing tables');
    
    await client.query(`
      CREATE TABLE users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        student_id VARCHAR(50) UNIQUE,
        department VARCHAR(100),
        year INTEGER,
        phone VARCHAR(20),
        role VARCHAR(20) DEFAULT 'student' CHECK (role IN ('student', 'admin')),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('✓ Created users table');
    
    await client.query(`
      CREATE TABLE complaints (
        id SERIAL PRIMARY KEY,
        complaint_id VARCHAR(50) UNIQUE NOT NULL,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        is_anonymous BOOLEAN DEFAULT FALSE,
        anonymous_name VARCHAR(100),
        incident_date DATE NOT NULL,
        incident_time TIME,
        location VARCHAR(255) NOT NULL,
        department VARCHAR(100) NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        severity VARCHAR(20) CHECK (severity IN ('low', 'medium', 'high', 'critical')),
        accused_name VARCHAR(255),
        accused_department VARCHAR(100),
        accused_year INTEGER,
        witnesses TEXT,
        status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'investigating', 'resolved', 'rejected')),
        priority VARCHAR(20) DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
        assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
        admin_notes TEXT,
        resolution_details TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        resolved_at TIMESTAMP
      );
    `);
    console.log('✓ Created complaints table');
    
    await client.query(`
      CREATE TABLE complaint_tracking (
        id SERIAL PRIMARY KEY,
        complaint_id INTEGER REFERENCES complaints(id) ON DELETE CASCADE,
        status VARCHAR(50) NOT NULL,
        changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('✓ Created complaint_tracking table');
    
    // Create indexes
    await client.query(`
      CREATE INDEX idx_complaints_status ON complaints(status);
      CREATE INDEX idx_complaints_department ON complaints(department);
      CREATE INDEX idx_complaints_created_at ON complaints(created_at);
      CREATE INDEX idx_complaints_user_id ON complaints(user_id);
      CREATE INDEX idx_complaints_complaint_id ON complaints(complaint_id);
      CREATE INDEX idx_complaint_tracking_complaint_id ON complaint_tracking(complaint_id);
    `);
    console.log('✓ Created indexes');
    
    // Create trigger function
    await client.query(`
      CREATE OR REPLACE FUNCTION update_updated_at_column()
      RETURNS TRIGGER AS $func$
      BEGIN
        NEW.updated_at = CURRENT_TIMESTAMP;
        RETURN NEW;
      END;
      $func$ language 'plpgsql';
    `);
    console.log('✓ Created trigger function');
    
    // Create triggers
    await client.query(`
      CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
      
      CREATE TRIGGER update_complaints_updated_at BEFORE UPDATE ON complaints
        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    `);
    console.log('✓ Created triggers')
    
    // Create admin user with properly hashed password
    const adminPassword = await bcrypt.hash('admin123', 10);
    await client.query(`
      INSERT INTO users (name, email, password, role, department)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (email) DO NOTHING
    `, ['Admin User', 'admin@college.edu', adminPassword, 'admin', 'Administration']);
    
    // Create some sample students for testing
    const studentPassword = await bcrypt.hash('student123', 10);
    await client.query(`
      INSERT INTO users (name, email, password, student_id, department, year, phone, role)
      VALUES 
        ($1, $2, $3, $4, $5, $6, $7, $8),
        ($9, $10, $11, $12, $13, $14, $15, $16)
      ON CONFLICT (email) DO NOTHING
    `, [
      'John Doe', 'john@college.edu', studentPassword, 'STU001', 'Computer Science', 2, '1234567890', 'student',
      'Jane Smith', 'jane@college.edu', studentPassword, 'STU002', 'Electronics', 1, '0987654321', 'student'
    ]);
    
    console.log('✅ Database initialized successfully!');
    console.log('\nDefault credentials:');
    console.log('Admin - Email: admin@college.edu, Password: admin123');
    console.log('Student - Email: john@college.edu, Password: student123');
    console.log('Student - Email: jane@college.edu, Password: student123');
    
  } catch (error) {
    console.error('❌ Error initializing database:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

// Run initialization
initializeDatabase().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
