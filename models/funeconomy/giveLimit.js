const mongoose = require('mongoose');

// Total cash yang dikirim / diterima lewat give dan di-drop lewat drop per hari (hari WIB). _id = userId.
const schema = new mongoose.Schema({
    _id: { type: String, required: true },
    day: { type: Number, default: 0 },
    sent: { type: Number, default: 0 },
    received: { type: Number, default: 0 },
    dropped: { type: Number, default: 0 }
}, { versionKey: false });

const Model = mongoose.models.FunGiveLimit || mongoose.model('FunGiveLimit', schema);

async function getUsage(userId, day) {
    const doc = await Model.findById(userId).lean();
    if (!doc || doc.day !== day) return { sent: 0, received: 0, dropped: 0 };
    return { sent: doc.sent ?? 0, received: doc.received ?? 0, dropped: doc.dropped ?? 0 };
}

// Tambah pemakaian secara atomik; false jika akan melewati limit.
async function reserve(userId, field, amount, limit, day) {
    if (amount > limit) return false;
    await Model.updateOne({ _id: userId, day: { $ne: day } }, { $set: { day, sent: 0, received: 0, dropped: 0 } });
    try {
        const doc = await Model.findOneAndUpdate(
            { _id: userId, day, [field]: { $lte: limit - amount } },
            { $inc: { [field]: amount }, $setOnInsert: { day } },
            { upsert: true, new: true }
        );
        return !!doc;
    } catch (error) {
        if (error?.code === 11000) return false;
        throw error;
    }
}

async function release(userId, field, amount, day) {
    await Model.updateOne({ _id: userId, day }, { $inc: { [field]: -amount } });
}

module.exports = { getUsage, reserve, release };
