const uri = "mongodb+srv://cluster0.sb0amk4.mongodb.net/cocacola_erp";

db = db.getSiblingDB('cocacola_erp');

const cutoff = new Date('2026-02-28T00:00:00.000Z');

const total = db.rgbtrackings.countDocuments({ createdAt: { $lt: cutoff } });
print("=== Total records before 28 Feb 2026: " + total + " ===\n");

const drivers = db.rgbtrackings.aggregate([
  { $match: { createdAt: { $lt: cutoff } } },
  { $group: {
      _id: "$driverId",
      driverName: { $first: "$driverName" },
      count: { $sum: 1 },
      oldest: { $min: "$createdAt" },
      newest: { $max: "$createdAt" }
  }},
  { $sort: { driverName: 1 } }
]).toArray();

print("Drivers with old records:");
drivers.forEach(d => {
  print(`  Driver: ${d.driverName || '(no name)'} | Records: ${d.count} | From: ${d.oldest ? d.oldest.toISOString().split('T')[0] : '-'} → ${d.newest ? d.newest.toISOString().split('T')[0] : '-'}`);
});
