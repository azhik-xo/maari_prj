const mongoose = require('mongoose');

const visitorSchema = new mongoose.Schema(
  {
    passId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: [true, 'Visitor name is required'],
      trim: true,
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    idProofType: {
      type: String,
      enum: ['AADHAAR', 'DRIVING_LICENSE', 'COLLEGE_ID', 'PASSPORT', 'OTHER'],
      required: [true, 'ID proof type is required'],
    },
    idProofNumber: {
      type: String,
      required: [true, 'ID proof number is required'],
      trim: true,
    },
    photoUrl: {
      type: String,
      default: '',
    },
    visitorType: {
      type: String,
      enum: ['PARENT', 'VENDOR', 'GUEST', 'ALUMNI', 'INTERVIEW', 'OTHER'],
      default: 'GUEST',
    },
    purpose: {
      type: String,
      required: [true, 'Purpose of visit is required'],
      trim: true,
    },
    hostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Host faculty or staff member is required'],
    },
    department: {
      type: String,
      trim: true,
      default: '',
    },
    expectedDurationHours: {
      type: Number,
      default: 2,
      min: [0.5, 'Expected duration must be at least 0.5 hours'],
      max: [24, 'Expected duration cannot exceed 24 hours'],
    },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'CHECKED_IN', 'CHECKED_OUT', 'EXPIRED'],
      default: 'PENDING',
    },
    qrToken: {
      type: String,
      default: null,
      trim: true,
    },
    qrDataUrl: {
      type: String,
      default: '',
    },
    validUntil: {
      type: Date,
      required: true,
    },
    isPreRegistered: {
      type: Boolean,
      default: false,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    checkInTime: {
      type: Date,
      default: null,
    },
    checkOutTime: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

visitorSchema.index({ hostId: 1, status: 1, createdAt: -1 });
visitorSchema.index(
  { qrToken: 1 },
  { unique: true, partialFilterExpression: { qrToken: { $type: 'string' } } }
);

module.exports = mongoose.model('Visitor', visitorSchema);
