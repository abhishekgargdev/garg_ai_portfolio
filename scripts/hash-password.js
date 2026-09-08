#!/usr/bin/env node
const bcrypt = require('bcryptjs');

const password = process.argv[2];

if (!password || password.length < 8) {
  process.stderr.write(
    'Usage: node scripts/hash-password.js "<YourStrongPassword>"\nPassword must be at least 8 characters.\n',
  );
  process.exit(1);
}

const SALT_ROUNDS = 12;
const hash = bcrypt.hashSync(password, SALT_ROUNDS);
process.stdout.write(`ADMIN_PASSWORD_HASH="${hash}"\n`);
