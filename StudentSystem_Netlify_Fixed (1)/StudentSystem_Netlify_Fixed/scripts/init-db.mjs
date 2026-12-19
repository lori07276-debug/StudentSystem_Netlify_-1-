import { readFile } from 'node:fs/promises';
import { query, closeDb } from '../src/db.mjs';
import { hashPassword, validPassword, usernamePattern } from '../src/security.mjs';
try {
  await query(await readFile(new URL('../src/schema.sql',import.meta.url),'utf8'));
  const result = await query("SELECT id FROM student_records_v2.users WHERE role='admin' LIMIT 1");
  if (!result.rowCount) {
    const username = process.env.ADMIN_USERNAME || 'admin';
    const password = process.env.ADMIN_PASSWORD;
    if (!usernamePattern.test(username) || !validPassword(password) || password.length < 12) throw new Error('First deployment needs ADMIN_PASSWORD (12-72 bytes) and optional ADMIN_USERNAME (3-30 letters, digits or underscores).');
    const hash = await hashPassword(password);
    await query("INSERT INTO student_records_v2.users (username,password_hash,role) VALUES ($1,$2,'admin') ON CONFLICT DO NOTHING",[username,hash]);
  }
  console.log('Student Records database schema is ready. Existing records were not removed.');
} catch (error) { console.error('Database setup failed:',error.message); process.exitCode=1; }
finally { await closeDb(); }
