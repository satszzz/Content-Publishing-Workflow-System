const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
    },
    seq: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    versionKey: false,
  }
);

counterSchema.statics.getNextContentNo = async function getNextContentNo() {
  const year = new Date().getFullYear();
  const counterId = `contentNo-${year}`;
  const updated = await this.findByIdAndUpdate(
    counterId,
    { $inc: { seq: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  const padded = String(updated.seq).padStart(6, '0');
  return `PUB-${year}-${padded}`;
};

const Counter = mongoose.model('Counter', counterSchema);

module.exports = Counter;
