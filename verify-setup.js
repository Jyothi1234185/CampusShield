// Verification script to check database setup
const pool = require('./database/config');

async function verifySetup() {
    console.log('\n========================================');
    console.log('Anti-Ragging Portal - Setup Verification');
    console.log('========================================\n');
    
    try {
        // Test database connection
        console.log('1. Testing database connection...');
        const client = await pool.connect();
        console.log('   ✓ Database connection successful\n');
        
        // Check if tables exist
        console.log('2. Checking database tables...');
        const tablesResult = await client.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_type = 'BASE TABLE'
            ORDER BY table_name
        `);
        
        const requiredTables = ['users', 'complaints', 'complaint_tracking'];
        const existingTables = tablesResult.rows.map(row => row.table_name);
        
        for (const table of requiredTables) {
            if (existingTables.includes(table)) {
                console.log(`   ✓ Table '${table}' exists`);
            } else {
                console.log(`   ✗ Table '${table}' is MISSING!`);
            }
        }
        console.log('');
        
        // Check for admin user
        console.log('3. Checking for admin user...');
        const adminResult = await client.query(
            "SELECT id, name, email FROM users WHERE role = 'admin' LIMIT 1"
        );
        
        if (adminResult.rows.length > 0) {
            console.log(`   ✓ Admin user found: ${adminResult.rows[0].email}`);
        } else {
            console.log('   ✗ No admin user found. Please run: npm run init-db');
        }
        console.log('');
        
        // Check for student users
        console.log('4. Checking for student users...');
        const studentsResult = await client.query(
            "SELECT COUNT(*) as count FROM users WHERE role = 'student'"
        );
        console.log(`   ✓ Found ${studentsResult.rows[0].count} student user(s)`);
        console.log('');
        
        // Check complaints
        console.log('5. Checking complaints table...');
        const complaintsResult = await client.query(
            'SELECT COUNT(*) as count FROM complaints'
        );
        console.log(`   ✓ Found ${complaintsResult.rows[0].count} complaint(s)`);
        console.log('');
        
        // Check indexes
        console.log('6. Checking indexes...');
        const indexResult = await client.query(`
            SELECT indexname 
            FROM pg_indexes 
            WHERE tablename IN ('users', 'complaints', 'complaint_tracking')
            ORDER BY indexname
        `);
        console.log(`   ✓ Found ${indexResult.rows.length} index(es)`);
        console.log('');
        
        client.release();
        
        console.log('========================================');
        console.log('✓ Setup verification complete!');
        console.log('========================================\n');
        console.log('Your database is ready to use.');
        console.log('Start the server with: npm run dev\n');
        
    } catch (error) {
        console.error('✗ Verification failed!');
        console.error('Error:', error.message);
        console.log('\nTroubleshooting:');
        console.log('1. Check if PostgreSQL is running');
        console.log('2. Verify database credentials in .env file');
        console.log('3. Ensure database exists: CREATE DATABASE anti_ragging_db;');
        console.log('4. Run database initialization: npm run init-db\n');
    } finally {
        await pool.end();
    }
}

verifySetup();
