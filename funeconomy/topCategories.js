/*
 * Kategori leaderboard ala "owo top" (srank / sleaderboard).
 * Setiap kategori = satu pipeline dasar yang menghasilkan { uid, v, ...ekstra } per user.
 * Menambah kategori baru cukup menambah satu entri di CATEGORIES.
 */
const cfg = require('./config');
const emojis = require('./customEmoji');
const FunEconomy = require('../models/funeconomy/schema');
const FunCrate = require('../models/funeconomy/crate');
const FunAutohunt = require('../models/funeconomy/autohunt');
const FunTeam = require('../models/funeconomy/team');
const { dayNumber } = require('./commands/daily')._internals;

const globe = () => emojis.get('globe');

// Filter "hanya user di server ini". Akun FunEconomy punya guildIds; model lain memakai daftar userId server.
const guildUsersCache = new Map(); // guildId -> { at, ids }
async function guildUserIds(guildId) {
    const hit = guildUsersCache.get(guildId);
    if (hit && Date.now() - hit.at < 60000) return hit.ids;
    const ids = await FunEconomy.distinct('userId', { guildIds: guildId });
    guildUsersCache.set(guildId, { at: Date.now(), ids });
    return ids;
}

const FunAnimal = require('../models/funeconomy/animal');
const FunGuildBoss = require('../models/funeconomy/guildBoss');
const { RANKS, ANIMALS, ANIMALS_BY_RANK } = require('./zoo/data');
const { toLvl } = require('./battle/animalUtil');

// Kategori tanpa data di soza (belum dicatat): tetap tampil di menu seperti OwO, isinya kosong.
const NO_DATA = () => [{ $match: { _id: { $exists: false } } }];

const zooBranches = Object.entries(ANIMALS_BY_RANK)
    .filter(([rank, names]) => names.length && RANKS[rank])
    .map(([rank, names]) => ({ case: { $in: ['$name', names] }, then: RANKS[rank].points }));

// Urutan & judul sama seperti menu "owo top". "Cowoncy" -> Cash, "OwO" -> Soza.
const CATEGORIES = {
    huntbot: {
        name: 'Huntbot', desc: 'Leaderboard for the total animal essence within your huntbot.', emoji: '🤖',
        statLabel: 'Total Essence', rowLabel: 'total essence', model: FunAutohunt,
        stages: () => [{ $match: { essence: { $gt: 0 } } }, { $project: { uid: '$userId', v: '$essence' } }]
    },
    battlestreak: {
        name: 'Battle Streak', desc: 'Leaderboard for the current highest battle streak achieved.', emoji: '⚔️',
        statLabel: 'Streak', rowLabel: 'streak', model: FunTeam,
        stages: () => [
            { $project: { uid: '$userId', v: { $max: '$teams.streak' } } },
            { $match: { v: { $gt: 0 } } }
        ]
    },
    cash: {
        name: 'Cash', desc: 'Leaderboard for the amount of cash you have.', emoji: cfg.CASH_EMOJI,
        statLabel: 'Cash', rowLabel: 'cash', model: FunEconomy, fe: true,
        stages: () => [{ $match: { cash: { $gt: 0 } } }, { $project: { uid: '$userId', v: '$cash' } }]
    },
    curse: {
        name: 'Curse', desc: 'Leaderboard for your luck points from curses.', emoji: '💀',
        statLabel: 'Curse', rowLabel: 'curse', model: FunEconomy, fe: true, stages: NO_DATA
    },
    daily: {
        name: 'Daily Streak', desc: 'Leaderboard for the current highest daily streak.', emoji: '📅',
        statLabel: 'Streak', rowLabel: 'streak', model: FunEconomy, fe: true,
        stages: () => [
            { $match: { dailyStreak: { $gt: 0 }, lastDailyDay: { $gte: dayNumber() - 1 } } },
            { $project: { uid: '$userId', v: '$dailyStreak' } }
        ]
    },
    bossdamage: {
        name: 'Boss Damage', desc: 'Leaderboard for the total damage dealt to guild bosses.', get emoji() { return emojis.get('boss_ticket'); },
        statLabel: 'Damage', rowLabel: 'damage', model: FunGuildBoss, guildMatch: (guildId) => ({ guildId }),
        stages: () => [
            { $project: { d: { $objectToArray: '$damage' } } },
            { $unwind: '$d' },
            { $group: { _id: '$d.k', v: { $sum: '$d.v' } } },
            { $match: { v: { $gt: 0 } } },
            { $project: { uid: '$_id', v: 1 } }
        ]
    },
    bossdefeated: {
        name: 'Boss Defeated', desc: 'Leaderboard for the number of guild bosses defeated.', get emoji() { return emojis.get('boss_ticket'); },
        statLabel: 'Bosses Defeated', rowLabel: 'bosses defeated', model: FunGuildBoss, guildMatch: (guildId) => ({ guildId }),
        stages: () => [
            { $match: { status: 'defeated' } },
            { $unwind: '$fighters' },
            { $group: { _id: '$fighters', v: { $sum: 1 } } },
            { $project: { uid: '$_id', v: 1 } }
        ]
    },
    highlow: {
        name: 'HighLow Cashout', desc: 'Leaderboard for the highest HighLow cashout.', emoji: cfg.CASH_EMOJI,
        statLabel: 'Cashout', rowLabel: 'cashout', model: FunEconomy, fe: true, stages: NO_DATA
    },
    level: {
        name: 'Level', desc: 'Leaderboard for user levels.', emoji: '📊',
        statLabel: 'XP', model: FunEconomy, fe: true,
        stages: () => [{ $match: { xp: { $gt: 0 } } }, { $project: { uid: '$userId', v: '$xp', lvl: '$level' } }],
        row: (r, f) => `Lvl \`${r.lvl ?? 1}\` ${f(r.v)} xp`
    },
    pet: {
        name: 'Pet', desc: 'Leaderboard for your pet levels.', emoji: '🐶',
        statLabel: 'Level', totalLabel: 'pets', model: FunAnimal, pets: true,
        stages: () => [
            { $match: { xp: { $gt: 0 } } },
            { $project: { uid: '$userId', v: '$xp', animal: '$name', nick: '$nickname' } }
        ],
        stat: (r, f) => [`**Level:** Lvl: ${toLvl(r.v).lvl} ${f(r.v)} xp`, `**Pet:** ${ANIMALS[r.animal]?.uni ?? ''}`],
        row: (r, f) => `${ANIMALS[r.animal]?.uni ?? ''} ${r.nick || r.animal} - Lvl: ${toLvl(r.v).lvl} ${f(r.v)} xp`,
        plain: true
    },
    soza: {
        name: 'Soza', desc: 'Leaderboard for the number of times you said `soza` in the chat.', emoji: '💬',
        statLabel: 'Count', rowLabel: 'count', model: FunEconomy, fe: true, stages: NO_DATA
    },
    questseal: {
        name: 'Quest Seal', desc: 'Leaderboard for quest seal totals.', emoji: '🏅',
        statLabel: 'Seals', rowLabel: 'seals', model: FunEconomy, fe: true, stages: NO_DATA
    },
    cookie: {
        name: 'Cookie', desc: 'Leaderboard for the amount of cookies you have received.', emoji: '🍪',
        statLabel: 'Cookies', rowLabel: 'cookies', model: FunEconomy, fe: true, stages: NO_DATA
    },
    shard: {
        name: 'Weapon Shard', desc: 'Leaderboard for the amount of weapon shards you currently have.', get emoji() { return emojis.shard(); },
        statLabel: 'Shards', rowLabel: 'shards', model: FunCrate,
        stages: () => [{ $match: { shards: { $gt: 0 } } }, { $project: { uid: '$userId', v: '$shards' } }]
    },
    streakbreaker: {
        name: 'Streak Breaker', desc: 'Leaderboard for the highest battle streak broken.', emoji: '⚔️',
        statLabel: 'Streak', rowLabel: 'streak', model: FunEconomy, fe: true, stages: NO_DATA
    },
    zoo: {
        name: 'Zoo', desc: 'Leaderboard for the number of animals points in your zoo.', emoji: '🌿',
        statLabel: 'Zoo Points', rowLabel: 'zoo points', model: FunAnimal,
        stages: () => [
            { $match: { count: { $gt: 0 } } },
            { $addFields: { p: { $switch: { branches: zooBranches, default: 0 } } } },
            { $group: { _id: '$userId', v: { $sum: { $multiply: ['$count', '$p'] } } } },
            { $match: { v: { $gt: 0 } } },
            { $project: { uid: '$_id', v: 1 } }
        ],
        row: (r, f) => `${f(r.v)} zoo points`, plain: true
    }
};

const ORDER = Object.keys(CATEGORIES);
const ALIASES = {
    money: 'cash', cowoncy: 'cash', lvl: 'level', xp: 'level', streak: 'daily', battle: 'battlestreak', bs: 'battlestreak',
    shards: 'shard', hunt: 'huntbot', animals: 'zoo', pets: 'pet', boss: 'bossdamage', bosses: 'bossdefeated',
    seal: 'questseal', seals: 'questseal', cookies: 'cookie', breaker: 'streakbreaker'
};
const resolveCategory = (key) => (CATEGORIES[key] ? key : ALIASES[key] || null);

/** Pipeline lengkap (sudah difilter server bila scope = guild). */
async function pipeline(cat, scope, guildId) {
    const base = cat.stages();
    if (scope !== 'guild') return base;
    if (cat.guildMatch) return [{ $match: cat.guildMatch(guildId) }, ...base];
    if (cat.fe) return [{ $match: { guildIds: guildId } }, ...base];
    return [{ $match: { userId: { $in: await guildUserIds(guildId) } } }, ...base];
}

async function fetchPage(key, { scope, guildId, page, perPage }) {
    const cat = CATEGORIES[key];
    const pipe = await pipeline(cat, scope, guildId);
    const counted = await cat.model.aggregate([...pipe, { $count: 'n' }]);
    const total = counted[0]?.n ?? 0;
    const pages = Math.max(1, Math.ceil(total / perPage));
    const current = Math.min(Math.max(page, 1), pages);
    const rows = await cat.model.aggregate([
        ...pipe, { $sort: { v: -1, uid: 1 } }, { $skip: (current - 1) * perPage }, { $limit: perPage }
    ]);
    return { rows, total, pages, page: current };
}

async function rankOf(key, userId, { scope, guildId }) {
    const cat = CATEGORIES[key];
    const pipe = await pipeline(cat, scope, guildId);
    const mineRows = await cat.model.aggregate([...pipe, { $match: { uid: userId } }, { $sort: { v: -1 } }, { $limit: 1 }]);
    const me = mineRows[0];
    if (!me) return { rank: null, value: 0, row: null };
    const ahead = await cat.model.aggregate([...pipe, { $match: { v: { $gt: me.v } } }, { $count: 'n' }]);
    return { rank: (ahead[0]?.n ?? 0) + 1, value: me.v, row: me };
}

/** Ubah string emoji ("<:a:123>", "<a:a:123>", atau unicode) jadi objek emoji untuk select menu / tombol. */
function parseEmoji(text) {
    const match = /^<(a?):(\w+):(\d+)>$/.exec(String(text || ''));
    if (match) return { id: match[3], name: match[2], animated: !!match[1] };
    return text ? { name: String(text) } : undefined;
}

module.exports = { CATEGORIES, ORDER, globe, resolveCategory, fetchPage, rankOf, parseEmoji };
