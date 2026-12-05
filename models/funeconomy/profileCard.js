const mongoose = require('mongoose');

// Pengaturan kartu `sprofile` per user. XP, level, rank, team, dan marriage diambil dari data yang sudah ada.
const profileCardSchema = new mongoose.Schema({
    userId: { type: String, required: true, unique: true },
    about: { type: String, default: '' },
    title: { type: String, default: '' },
    accent: { type: String, default: '' },          // "#RRGGBB" atau kosong (putih)
    background: { type: String, default: '' },      // nama tema, kosong = bawaan
    wallpaper: { type: Buffer, select: false },     // gambar sendiri (JPEG), menggantikan tema
    isPublic: { type: Boolean, default: true }
}, { timestamps: true });

function asBuffer(value) {
    if (Buffer.isBuffer(value)) return value;
    if (value?.buffer && Buffer.isBuffer(value.buffer)) return Buffer.from(value.buffer);
    return null;
}

profileCardSchema.statics.getWithWallpaper = async function getWithWallpaper(userId) {
    const doc = await this.findOne({ userId }).select('+wallpaper').lean();
    return doc ? { ...doc, wallpaper: asBuffer(doc.wallpaper) } : null;
};

profileCardSchema.statics.setFields = function setFields(userId, fields) {
    return this.updateOne({ userId }, { $set: fields }, { upsert: true, setDefaultsOnInsert: true });
};

module.exports = mongoose.models.FunProfileCard || mongoose.model('FunProfileCard', profileCardSchema);
