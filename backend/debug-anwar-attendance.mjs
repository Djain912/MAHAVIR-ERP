/**
 * Debug script: Print all attendance records for loaders in May 2026
 * and show how they get grouped by date.
 * Run: node debug-anwar-attendance.mjs
 */
import 'dotenv/config';
import mongoose from 'mongoose';

const MONTH = 5;
const YEAR = 2026;

await mongoose.connect(process.env.MONGODB_URI);
console.log('Connected to MongoDB');

const startDate = new Date(YEAR, MONTH - 1, 1);
const endDate = new Date(YEAR, MONTH, 0, 23, 59, 59, 999);

const records = await mongoose.connection.db.collection('attendances').find({
  date: { $gte: startDate, $lte: endDate },
  employeeType: 'Loader'
}).sort({ employeeId: 1, date: 1, shift: 1 }).toArray();

console.log(`\nTotal attendance records for Loaders in ${MONTH}/${YEAR}: ${records.length}\n`);

// Group by employee
const byEmployee = {};
records.forEach(r => {
  const empId = r.employeeId.toString();
  if (!byEmployee[empId]) byEmployee[empId] = [];
  byEmployee[empId].push(r);
});

// For each employee, group by date
for (const [empId, recs] of Object.entries(byEmployee)) {
  // Try to find loader name
  const loader = await mongoose.connection.db.collection('loaders').findOne({ _id: new mongoose.Types.ObjectId(empId) }, { projection: { name: 1, shiftCount: 1 } });
  const name = loader?.name || empId;
  
  const byDate = {};
  recs.forEach(r => {
    const d = new Date(r.date);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    if (!byDate[dateStr]) byDate[dateStr] = [];
    byDate[dateStr].push({ shift: r.shift, status: r.status });
  });

  let present = 0, absent = 0, halfDay = 0;
  for (const [dateStr, shifts] of Object.entries(byDate)) {
    const statuses = shifts.map(s => s.status);
    const allPresent = statuses.every(s => s === 'Present');
    const allAbsent = statuses.every(s => s === 'Absent');
    const hasPresent = statuses.includes('Present');
    const hasAbsent = statuses.includes('Absent');

    let combined = 'Absent';
    if (allPresent) combined = 'Present';
    else if (allAbsent) combined = 'Absent';
    else if (hasPresent && hasAbsent) combined = 'Half-Day';

    if (combined === 'Present') present++;
    else if (combined === 'Absent') absent++;
    else if (combined === 'Half-Day') halfDay++;
  }

  console.log(`\nEmployee: ${name} (shiftCount: ${loader?.shiftCount})`);
  Object.entries(byDate).forEach(([d, shifts]) => {
    console.log(`  ${d}: ${shifts.map(s => `${s.shift}=${s.status}`).join(', ')}`);
  });
  console.log(`  → Summary: P=${present} A=${absent} HD=${halfDay}`);
}

await mongoose.disconnect();
process.exit(0);
