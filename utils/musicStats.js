// Mencatat berapa lama tiap orang mendengarkan musik bot (untuk kartu s!profile).
// Setiap TICK_MS, tiap player yang sedang memutar lagu mencatat waktu untuk semua orang (bukan bot, tidak deafen)
// di voice channel bot: total, per server, per teman (orang lain yang ikut mendengar), dan per lagu.
const crypto = require('crypto');
const MusicStats = require('../models/music/MusicStats');

const TICK_MS = 30 * 1000;
const PRUNE_EVERY = 40;     // ticks (~20 menit)
const KEEP = { servers: 100, friends: 150, tracks: 150 };
const LIMIT = { servers: 150, friends: 250, tracks: 250 };

const trackKey = (track) => crypto
    .createHash('sha1')
    .update(String(track?.info?.identifier || track?.info?.uri || track?.info?.title || 'unknown'))
    .digest('hex')
    .slice(0, 12);

const cleanTitle = (title) => String(title || 'Unknown track').replace(/\s+/g, ' ').trim().slice(0, 80);

/** Pendengar yang dihitung: manusia di channel, tidak deafen. */
function listenersOf(channel) {
    return [...(channel?.members?.values?.() || [])].filter(
        (m) => !m.user.bot && !m.voice?.deaf && !m.voice?.selfDeaf
    );
}

/** Operasi database untuk satu tick pada satu player (dipisah supaya bisa diuji). */
function buildOps({ guildId, track, listeners, elapsed }) {
    const key = trackKey(track);
    const title = cleanTitle(track?.info?.title);
    return listeners.map((member) => {
        const inc = { totalMs: elapsed, [`servers.${guildId}`]: elapsed, [`tracks.${key}.ms`]: elapsed };
        for (const other of listeners) if (other.id !== member.id) inc[`friends.${other.id}`] = elapsed;
        return {
            updateOne: {
                filter: { userId: member.id },
                update: { $inc: inc, $set: { [`tracks.${key}.title`]: title } },
                upsert: true
            }
        };
    });
}

const msOf = (value) => (typeof value === 'number' ? value : value?.ms || 0);

/** Buang entri terkecil kalau satu daftar sudah terlalu panjang. */
async function prune(userId) {
    const doc = await MusicStats.findOne({ userId }).lean();
    if (!doc) return;
    const unset = {};
    for (const field of Object.keys(KEEP)) {
        const entries = Object.entries(doc[field] || {});
        if (entries.length <= LIMIT[field]) continue;
        entries.sort((a, b) => msOf(b[1]) - msOf(a[1]));
        for (const [key] of entries.slice(KEEP[field])) unset[`${field}.${key}`] = '';
    }
    if (Object.keys(unset).length) await MusicStats.updateOne({ userId }, { $unset: unset });
}

let timer = null;

function start(client) {
    if (timer) return;
    let last = Date.now();
    let ticks = 0;
    const touched = new Set();
    timer = setInterval(async () => {
        const now = Date.now();
        const elapsed = Math.min(now - last, TICK_MS * 2);
        last = now;
        ticks += 1;
        try {
            const ops = [];
            for (const player of client.riffy?.players?.values?.() || []) {
                if (!player?.playing || player.paused || !player.current?.info) continue;
                const channel = client.guilds.cache.get(player.guildId)?.channels?.cache?.get(player.voiceChannel);
                const listeners = listenersOf(channel);
                if (!listeners.length) continue;
                ops.push(...buildOps({ guildId: player.guildId, track: player.current, listeners, elapsed }));
                for (const member of listeners) touched.add(member.id);
            }
            if (ops.length) await MusicStats.bulkWrite(ops, { ordered: false });
            if (ticks % PRUNE_EVERY === 0) {
                const ids = [...touched];
                touched.clear();
                for (const id of ids) await prune(id);
            }
        } catch (error) {
            console.error('[MUSIC STATS] Tick failed:', error.message);
        }
    }, TICK_MS);
    timer.unref?.();
}

/** Tiga teratas dari satu daftar: [{ key, ms, title? }] urut terbesar. */
function top(map, count = 3) {
    return Object.entries(map || {})
        .map(([key, value]) => ({ key, ms: msOf(value), title: value?.title }))
        .filter((e) => e.ms > 0)
        .sort((a, b) => b.ms - a.ms)
        .slice(0, count);
}

/** 3d 4h / 22h 47m / 3h 2m / 45m / 20s */
function formatDuration(ms) {
    const total = Math.floor(ms / 1000);
    const d = Math.floor(total / 86400);
    const h = Math.floor((total % 86400) / 3600);
    const m = Math.floor((total % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m`;
    return `${total}s`;
}

async function getStats(userId) {
    return (await MusicStats.findOne({ userId }).lean()) || { totalMs: 0, servers: {}, friends: {}, tracks: {} };
}

async function setBackground(userId, { theme, image }) {
    const update = image
        ? { $set: { bgImage: image } }
        : { $set: { background: theme, bgImage: null } };
    await MusicStats.updateOne({ userId }, update, { upsert: true });
}

module.exports = { setBackground, TICK_MS, start, buildOps, listenersOf, trackKey, top, formatDuration, getStats, prune };
