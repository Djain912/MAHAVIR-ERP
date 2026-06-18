import mongoose from 'mongoose';

const MONGODB_URI = 'mongodb+srv://zootechxai_db_user:RnGF8oggYXsbv89o@cluster0.sb0amk4.mongodb.net/cocacola_erp?retryWrites=true&w=majority';

async function run() {
  await mongoose.connect(MONGODB_URI);
  console.log("Connected to MongoDB!");
  
  const slip = await mongoose.connection.db.collection('salaryslips').findOne({
    employeeId: new mongoose.Types.ObjectId('69a1345bfbd1fe007a3da1b8'),
    month: 5,
    year: 2026
  });
  
  console.log("Found Slip:", JSON.stringify(slip, null, 2));
  
  await mongoose.disconnect();
}

run().catch(console.error);
