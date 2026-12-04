const mongoose = require('mongoose');

const blacklistSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      default: null,
      trim: true,
    },
    idProofNumber: {
      type: String,
      default: null,
      trim: true,
    },
    reason: {
      type: String,
      required: [true, 'Blacklist reason is required'],
      trim: true,
    },
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

blacklistSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: 'string' } } }
);
blacklistSchema.index(
  { idProofNumber: 1 },
  { unique: true, partialFilterExpression: { idProofNumber: { $type: 'string' } } }
);

module.exports = mongoose.model('Blacklist', blacklistSchema);
