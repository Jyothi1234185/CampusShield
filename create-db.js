// Script to create the database
require('dotenv').config();
const { Client } = require('pg');

async function createDatabase() {
    // Connect to postgres default database first
    const client = new Client({
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT || 5432,
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD,
        database: 'postgres' // Connect to default postgres database
    });

    try {
        await client.connect();
        console.log('✓ Connected to PostgreSQL');

        // Check if database exists
        const result = await client.query(
            "SELECT 1 FROM pg_database WHERE datname = $1",
            [process.env.DB_NAME || 'anti_ragging_db']
        );

        if (result.rows.length > 0) {
            console.log(`✓ Database '${process.env.DB_NAME}' already exists`);
        } else {
            // Create database
            await client.query(`CREATE DATABASE ${process.env.DB_NAME || 'anti_ragging_db'}`);
            console.log(`✓ Database '${process.env.DB_NAME}' created successfully`);
        }

        await client.end();
        console.log('\n✓ Database is ready!');
        console.log('Now run: npm run init-db');
    } catch (error) {
        console.error('✗ Error:', error.message);
        console.error('\nPlease check:');
        console.error('1. PostgreSQL is running');
        console.error('2. Credentials in .env file are correct');
        console.error('3. User has permission to create databases');
        process.exit(1);
    }
}

createDatabase();
