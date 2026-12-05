/*
 * Catatan hadiah event: dicatat tiap kali hadiah event jatuh, dibaca oleh `sev drop`.
 * Pencatatan tidak pernah melempar error supaya hunt/battle tidak terganggu.
 */
const cfg = require('./config');
const gems = require('./zoo/gems');
const emojis = require('./customEmoji');

const DUPLICATE_KEY = 11000;
const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (now = Date.now()) => Math.floor((now + cfg.TIMEZONE_OFFSET_HOURS * 3600 * 1000) / DAY_MS);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const model = () => require('../models/funeconomy/eventDrop');

// Urutan tampil. emoji dipanggil saat dirender karena emoji kustom baru siap setelah bot menyala.
const ITEMS = [
    { kind: 'cash', label: 'Cash', emoji: () => cfg.CASH_EMOJI },
    { kind: 'lootbox', label: 'Lootboxes', emoji: () => emojis.lootbox() },
    { kind: 'crate', label: 'Crates', emoji: () => emojis.crate() },
    { kind: 'shards', label: 'Weapon Shards', emoji: () => emojis.shard() },
    { kind: 'floot', label: 'Fabled Lootboxes', emoji: () => emojis.floot() },
    {
        kind: 'gem', label: 'Fabled Special Gems',
        emoji: () => Object.values(gems.GEMS).find((g) => g.type === 'Special' && g.rank === 'fabled')?.emoji || '⭐'
    }
];

/** Catat satu hadiah. drop = { kind, amount, count } (count = nomor jatah hari ini). */
async function record(userId, event, drop, now = Date.now()) {
    try {
        const Drop = model();
        const day = dayNumber(now);
        userId = String(userId);
        await Drop.updateOne({ userId, event }, { $setOnInsert: { day: -1, today: {}, total: {} } }, { upsert: true })
            .catch((error) => { if (error?.code !== DUPLICATE_KEY) throw error; });
        // Hari berganti: kosongkan "today" (atomik, hanya satu proses yang berhasil)
        await Drop.updateOne({ userId, event, day: { $ne: day } }, { $set: { day, today: {} } });
        const amount = drop.amount || 1;
        await Drop.updateOne({ userId, event }, {
            $inc: {
                [`total.${drop.kind}.amount`]: amount, [`total.${drop.kind}.count`]: 1,
                [`today.${drop.kind}.amount`]: amount, [`today.${drop.kind}.count`]: 1
            },
            $set: { lastAt: new Date(now), lastCount: drop.count || 0 }
        });
    } catch (error) {
        console.error('[EVENT] drop log failed:', error.message);
    }
}

/** Data user untuk satu event (atau event terbaru yang punya catatan kalau event = null). */
async function get(userId, event = null) {
    const Drop = model();
    const filter = { userId: String(userId), ...(event ? { event } : {}) };
    return Drop.findOne(filter).sort({ lastAt: -1 }).lean();
}

const sumCount = (stats) => Object.values(stats || {}).reduce((total, s) => total + (s?.count || 0), 0);

function lines(stats) {
    const out = [];
    for (const item of ITEMS) {
        const s = stats?.[item.kind];
        if (s?.count) out.push(`${item.emoji()} ${item.label}: **${fmt(s.amount)}** (x${fmt(s.count)})`);
    }
    return out;
}

/** Teks embed `sev drop`. limit = jatah per hari. */
function describe(doc, { limit, now = Date.now() } = {}) {
    const today = doc && doc.day === dayNumber(now) ? doc.today : {};
    const last = doc?.lastAt
        ? `**Last drop:** ${doc.lastCount}/${limit} on <t:${Math.floor(new Date(doc.lastAt).getTime() / 1000)}:f>`
        : '**Last drop:** none yet';
    const todayLines = lines(today);
    const totalLines = lines(doc?.total);
    return [
        last, '',
        `### Today (${sumCount(today)})`,
        todayLines.length ? todayLines.join('\n') : 'No data!',
        `### Entire event (${sumCount(doc?.total)})`,
        totalLines.length ? totalLines.join('\n') : 'No data!'
    ].join('\n');
}

module.exports = { record, get, describe, dayNumber, ITEMS };
