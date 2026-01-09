#!/usr/bin/env node
/**
 * Database Migration Script
 * Adds is_owner column to users table
 * Usage: node migrate-is-owner.js
 */

const mysql = require('mysql2/promise');
require('dotenv').config();

const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME } = require('./config/env');

async function runMigration() {
  let connection;
  
  try {
    console.log('🔄 Connecting to database...');
    connection = await mysql.createConnection({
      host: DB_HOST || 'localhost',
      user: DB_USER || 'root',
      password: DB_PASSWORD || '',
      database: DB_NAME || 'rental_db'
    });
    
    console.log('✅ Connected to database');
    
    // Check if column exists
    console.log('\n📋 Checking if is_owner column exists...');
    const [columns] = await connection.execute(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS 
       WHERE TABLE_NAME='users' AND TABLE_SCHEMA=? AND COLUMN_NAME='is_owner'`,
      [DB_NAME || 'rental_db']
    );
    
    if (columns.length > 0) {
      console.log('✅ Column is_owner already exists');
      return;
    }
    
    console.log('❌ Column is_owner NOT found. Adding it...\n');
    
    // Add is_owner column
    console.log('Adding is_owner column...');
    await connection.execute(
      `ALTER TABLE users ADD COLUMN is_owner BOOLEAN DEFAULT FALSE AFTER is_verified`
    );
    console.log('✅ is_owner column added');
    
    // Add index
    console.log('Adding index on is_owner...');
    await connection.execute(
      `ALTER TABLE users ADD INDEX idx_is_owner (is_owner)`
    );
    console.log('✅ Index created');
    
    // Verify
    console.log('\n📊 Verifying migration...');
    const [updated] = await connection.execute(
      `SELECT COLUMN_NAME, COLUMN_TYPE, COLUMN_DEFAULT 
       FROM information_schema.COLUMNS 
       WHERE TABLE_NAME='users' AND TABLE_SCHEMA=? AND COLUMN_NAME='is_owner'`,
      [DB_NAME || 'rental_db']
    );
    
    if (updated.length > 0) {
      console.log('\n✅ MIGRATION SUCCESSFUL!\n');
      console.log('Column Details:');
      console.log(updated[0]);
      console.log('\n✨ is_owner column is now ready for use!');
      console.log('✨ Admin can now approve owner verifications and set is_owner=true\n');
    } else {
      throw new Error('Column verification failed');
    }
    
  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

// Run migration
runMigration().then(() => {
  process.exit(0);
}).catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
