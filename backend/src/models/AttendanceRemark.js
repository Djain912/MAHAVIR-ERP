import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  employeeId: { type: mongoose.Schema.Types.ObjectId, required: true, refPath: 'employeeType' },
  employeeType: { type: String, enum: ['Driver', 'Loader'], required: true },
  month: { type: String, required: true },
  text: { type: String, required: true, trim: true, maxlength: 1000 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Driver' }
}, { timestamps: true });

schema.index({ employeeId: 1, month: 1, createdAt: -1 });

export default mongoose.model('AttendanceRemark', schema);
