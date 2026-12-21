const mongoose = require('mongoose');

const stockAlertSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    location: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', required: true },
    currentQuantity: { type: Number, required: true, min: 0 },
    minimumStockLevel: { type: Number, required: true, min: 0 },
    severity: { type: String, enum: ['low', 'critical'], required: true },
    status: { type: String, enum: ['active', 'resolved'], default: 'active', index: true },
    triggeredAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date, default: null },
    lastCheckedAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

stockAlertSchema.index({ product: 1, location: 1 }, { unique: true, partialFilterExpression: { status: 'active' } });
stockAlertSchema.index({ status: 1, severity: 1, triggeredAt: -1 });

module.exports = mongoose.models.StockAlert || mongoose.model('StockAlert', stockAlertSchema);
