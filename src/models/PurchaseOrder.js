const mongoose = require('mongoose');

const purchaseOrderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const purchaseOrderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, trim: true, uppercase: true, minlength: 3, maxlength: 64 },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
    location: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', required: true },
    items: {
      type: [purchaseOrderItemSchema],
      required: true,
      validate: { validator: (items) => items.length > 0, message: 'A purchase order requires at least one item' }
    },
    totalAmount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['draft', 'pending_approval', 'approved', 'shipped', 'received', 'cancelled'],
      default: 'draft',
      index: true
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    shippedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    cancellationReason: { type: String, trim: true, maxlength: 500, default: null },
    orderDate: { type: Date, default: Date.now },
    submittedDate: { type: Date, default: null },
    approvedDate: { type: Date, default: null },
    shippedDate: { type: Date, default: null },
    expectedDeliveryDate: { type: Date, default: null },
    receivedDate: { type: Date, default: null },
    statusHistory: [{
      status: { type: String, required: true, enum: ['draft', 'pending_approval', 'approved', 'shipped', 'received', 'cancelled'] },
      changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      changedAt: { type: Date, default: Date.now },
      note: { type: String, trim: true, maxlength: 500, default: null }
    }]
  },
  { timestamps: true }
);

purchaseOrderSchema.path('expectedDeliveryDate').validate(function validateDeliveryDate(value) {
  return !value || value >= this.orderDate;
}, 'Expected delivery date must be on or after the order date');

module.exports = mongoose.models.PurchaseOrder || mongoose.model('PurchaseOrder', purchaseOrderSchema);
