const pool = require('./database/config');

async function checkDatabase() {
  try {
    console.log('\n=== DATABASE CHECK ===\n');
    
    const client = await pool.connect();
    
    // 1. All complaints
    console.log('📋 ALL COMPLAINTS:');
    console.log('─'.repeat(100));
    const all = await client.query(`
      SELECT complaint_id, title, is_anonymous, status, severity, created_at 
      FROM complaints 
      ORDER BY created_at DESC
    `);
    
    if (all.rows.length === 0) {
      console.log('   No complaints found.');
    } else {
      all.rows.forEach((c, i) => {
        console.log(`${i+1}. ID: ${c.complaint_id}`);
        console.log(`   Title: ${c.title}`);
        console.log(`   Anonymous: ${c.is_anonymous ? 'Yes' : 'No'}`);
        console.log(`   Status: ${c.status}`);
        console.log(`   Severity: ${c.severity}`);
        console.log(`   Created: ${new Date(c.created_at).toLocaleString()}`);
        console.log('');
      });
    }
    
    // 2. Summary stats
    console.log('\n📊 SUMMARY:');
    console.log('─'.repeat(100));
    
    const stats = await client.query(`
      SELECT 
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE is_anonymous = true) as anonymous,
        COUNT(*) FILTER (WHERE is_anonymous = false) as registered,
        COUNT(*) FILTER (WHERE status = 'pending') as pending,
        COUNT(*) FILTER (WHERE status = 'resolved') as resolved
      FROM complaints
    `);
    
    const s = stats.rows[0];
    console.log(`   Total Complaints: ${s.total}`);
    console.log(`   Anonymous: ${s.anonymous}`);
    console.log(`   Registered: ${s.registered}`);
    console.log(`   Pending: ${s.pending}`);
    console.log(`   Resolved: ${s.resolved}`);
    
    // 3. Users
    console.log('\n👥 USERS:');
    console.log('─'.repeat(100));
    const users = await client.query('SELECT name, email, role FROM users ORDER BY created_at');
    users.rows.forEach((u, i) => {
      console.log(`${i+1}. ${u.name} (${u.email}) - Role: ${u.role}`);
    });
    
    console.log('\n' + '='.repeat(100) + '\n');
    
    client.release();
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkDatabase();
