const pool = require('./database/config');
const bcrypt = require('bcryptjs');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(prompt) {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

async function createAdmin() {
  try {
    console.log('\n=== CREATE/UPDATE ADMIN CREDENTIALS ===\n');
    
    const name = await question('Enter admin name: ');
    const email = await question('Enter admin email: ');
    const password = await question('Enter admin password: ');
    
    if (!name || !email || !password) {
      console.log('\n❌ All fields are required!');
      rl.close();
      process.exit(1);
    }
    
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    
    const client = await pool.connect();
    
    // Check if admin with this email exists
    const existing = await client.query(
      'SELECT * FROM users WHERE email = $1',
      [email]
    );
    
    if (existing.rows.length > 0) {
      // Update existing admin
      await client.query(
        'UPDATE users SET name = $1, password = $2, role = $3 WHERE email = $4',
        [name, hashedPassword, 'admin', email]
      );
      console.log(`\n✅ Admin credentials updated for: ${email}`);
    } else {
      // Create new admin
      await client.query(
        'INSERT INTO users (name, email, password, role, student_id, department, year, phone) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
        [name, email, hashedPassword, 'admin', null, 'Administration', null, null]
      );
      console.log(`\n✅ New admin created: ${email}`);
    }
    
    console.log('\n📋 LOGIN CREDENTIALS:');
    console.log(`   Email: ${email}`);
    console.log(`   Password: ${password}`);
    console.log('\n⚠️  Please save these credentials securely!\n');
    
    client.release();
    rl.close();
    process.exit(0);
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    rl.close();
    process.exit(1);
  }
}

createAdmin();
