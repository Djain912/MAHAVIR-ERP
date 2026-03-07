/**
 * Quick utility: Reset a driver's password by phone number
 * Usage: node reset-driver-password.js <phone> <newPassword>
 * Example: node reset-driver-password.js 8850349733 123456
 */

import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error('❌ MONGODB_URI not found in .env');
  process.exit(1);
}

const phone = process.argv[2];
const newPassword = process.argv[3];

if (!phone || !newPassword) {
  console.error('Usage: node reset-driver-password.js <phone> <newPassword>');
  console.error('Example: node reset-driver-password.js 8850349733 123456');
  process.exit(1);
}

const driverSchema = new mongoose.Schema({
  name: String,
  phone: String,
  password: String,
  role: String,
  active: Boolean,
}, { strict: false });

const Driver = mongoose.model('Driver', driverSchema);

async function resetPassword() {
  try {
    console.log(`🔌 Connecting to MongoDB...`);
    await mongoose.connect(MONGODB_URI);
    console.log(`✅ Connected`);

    const driver = await Driver.findOne({ phone });
    if (!driver) {
      console.error(`❌ No driver found with phone: ${phone}`);
      process.exit(1);
    }

    console.log(`👤 Found driver: ${driver.name} (${driver.role}) — active: ${driver.active}`);

    // Hash and save new password
    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(newPassword, salt);

    await Driver.updateOne({ phone }, { $set: { password: hashed } });

    console.log(`✅ Password successfully reset for ${driver.name} (${phone})`);
    console.log(`🔑 New password: ${newPassword}`);

  } catch (err) {
    console.error('❌ Error:', err.message);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Disconnected');
  }
}

resetPassword();
