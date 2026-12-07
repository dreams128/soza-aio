// models/boost/BoosterRole.js
// Custom role milik booster. Dihapus otomatis kalau boost-nya dicabut atau orangnya keluar server.
const mongoose = require('mongoose');

const boosterRoleSchema = new mongoose.Schema({
    guildId: { type: String, required: true },
    userId: { type: String, required: true },
    roleId: { type: String, required: true }
}, { timestamps: true });

boosterRoleSchema.index({ guildId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('BoosterRole', boosterRoleSchema);
