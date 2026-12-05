const mongoose = require('mongoose');

// Catatan hadiah event per user per event (untuk `sev drop`).
// total / today = { <jenis>: { amount, count } }; day = nomor hari yang dipakai "today"; lastCount = nomor jatah hari itu (1-10).
const eventDropSchema = new mongoose.Schema({
    userId: { type: String, required: true },
    event: { type: String, required: true },
    day: { type: Number, default: -1 },
    today: { type: Object, default: {} },
    total: { type: Object, default: {} },
    lastAt: { type: Date, default: null },
    lastCount: { type: Number, default: 0 }
}, { timestamps: true, minimize: false });

eventDropSchema.index({ userId: 1, event: 1 }, { unique: true });

module.exports = mongoose.models.FunEventDrop || mongoose.model('FunEventDrop', eventDropSchema);
