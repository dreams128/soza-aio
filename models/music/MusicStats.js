const mongoose = require('mongoose');

// Statistik dengar musik per orang. Kunci di dalam servers/friends/tracks dinamis, jadi dipakai Mixed:
//   servers: { <guildId>: ms }   friends: { <userId>: ms }   tracks: { <hash>: { ms, title } }
const musicStatsSchema = new mongoose.Schema(
    {
        userId: { type: String, required: true, unique: true, index: true },
        totalMs: { type: Number, default: 0 },
        servers: { type: mongoose.Schema.Types.Mixed, default: {} },
        friends: { type: mongoose.Schema.Types.Mixed, default: {} },
        tracks: { type: mongoose.Schema.Types.Mixed, default: {} },
        // Pengaturan kartu s!profile: nama tema, atau gambar sendiri (JPEG 900x600) yang menggantikan tema.
        background: { type: String, default: 'crimson' },
        bgImage: { type: Buffer, default: null }
    },
    { timestamps: true, minimize: false }
);

module.exports = mongoose.models.MusicStats || mongoose.model('MusicStats', musicStatsSchema);
