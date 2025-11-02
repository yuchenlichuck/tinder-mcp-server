#!/usr/bin/env node

/**
 * Generate Secure Secrets
 * Generates cryptographically secure secrets for the application
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

console.log('\n🔐 Generating secure secrets for Tinder API MCP Server...\n');

// Generate secrets
const tokenSecret = crypto.randomBytes(64).toString('hex');
const encryptionKey = crypto.randomBytes(32).toString('hex');
const jwtSecret = crypto.randomBytes(64).toString('hex');

console.log('Generated Secrets:');
console.log('==================\n');
console.log(`TOKEN_SECRET=${tokenSecret}`);
console.log(`ENCRYPTION_KEY=${encryptionKey}`);
console.log(`JWT_SECRET=${jwtSecret}`);
console.log('\n==================\n');

// Check if .env file exists
const envPath = path.join(__dirname, '..', '.env');
const envExamplePath = path.join(__dirname, '..', 'env.example');

if (fs.existsSync(envPath)) {
  console.log('⚠️  .env file already exists. Please update it manually with the secrets above.');
} else if (fs.existsSync(envExamplePath)) {
  // Read env.example
  let envContent = fs.readFileSync(envExamplePath, 'utf8');
  
  // Replace placeholders
  envContent = envContent.replace(
    /TOKEN_SECRET=.*/,
    `TOKEN_SECRET=${tokenSecret}`
  );
  envContent = envContent.replace(
    /ENCRYPTION_KEY=.*/,
    `ENCRYPTION_KEY=${encryptionKey}`
  );
  envContent = envContent.replace(
    /JWT_SECRET=.*/,
    `JWT_SECRET=${jwtSecret}`
  );
  
  // Write to .env
  fs.writeFileSync(envPath, envContent);
  
  console.log('✅ Created .env file with generated secrets!');
  console.log('⚠️  Remember to configure Twilio, Facebook, and Metorial credentials in .env\n');
} else {
  console.log('⚠️  env.example file not found. Please create .env file manually.\n');
}

console.log('🔒 Security Tips:');
console.log('   • Never commit .env file to version control');
console.log('   • Use different secrets for each environment');
console.log('   • Store production secrets in a secure vault');
console.log('   • Rotate secrets regularly\n');

