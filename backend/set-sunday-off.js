import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
const Loader = mongoose.model('Loader', new mongoose.Schema({}, { strict: false }));

const res = await Loader.updateMany(
  { name: { $in: ['Loader 4', 'Loader 2'] }, active: true },
  { $set: { sundayWorking: false } }
);
console.log('Updated:', res.modifiedCount, 'loaders to sundayWorking: false');

const loaders = await Loader.find({ active: true }, 'name sundayWorking').lean();
loaders.forEach(l => console.log(l.name, '- sundayWorking:', l.sundayWorking));

await mongoose.disconnect();
