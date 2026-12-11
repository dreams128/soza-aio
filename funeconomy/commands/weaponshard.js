// Based on OwO Bot by Christopher Thai, CC BY-NC-SA 4.0 (https://github.com/ChristopherBThai/Discord-OwO-Bot)
const emojis = require('../customEmoji');
const cfg = require('../config');
const weaponDb = require('../battle/weaponDb');
const crateDb = require('../battle/crateDb');
const weaponView = require('../battle/weaponView');
const { fmt, onCooldown, send } = require('../utils');
const cooldown = require('../cooldown');
const { fail, reply, DISMANTLE_EMOJI } = require('../battle/commandUtil');

const { BLANK } = require('../zoo/format');
const DISMANTLE_CONT = `${BLANK} **|** `;

async function dismantleRank(message, rankIndex) {
    const userId = message.author.id;
    const weapons = await weaponDb.findRankWeapons(userId, rankIndex);
    if (!weapons.length) return fail(message, 'you do not have any weapons with this rank!', 3000);
    // Konfirmasi dulu seperti ssell; pembongkarannya ada di battleButtons (fbattle:dw).
    const build = (options) => weaponView.sellMessage(userId, rankIndex, weapons, { ...options, mode: 'dismantle' });
    const sent = await message.channel.send({ ...build(), allowedMentions: { parse: [] } });
    require('./sell')._internals.expireSellButtons(sent, build);
    return sent;
}

async function dismantleId(message, token) {
    const userId = message.author.id;
    const uwid = weaponDb.expandUWID(token);
    if (!uwid) return fail(message, 'you do not have a weapon with this id!', 3000);
    const doc = await weaponDb.getWeaponDoc(uwid, userId);
    const weapon = doc ? weaponDb.parseWeapon(doc) : null;
    if (!weapon) return fail(message, 'you do not have a weapon with this id!', 3000);
    if (doc.animal) return fail(message, 'please unequip the weapon to dismantle it!', 3000);
    if (weapon.unsellable) return fail(message, 'This weapon cannot be dismantled!');
    if (doc.favorite) return fail(message, 'unfavorite this weapon to dismantle!');
    // Konfirmasi dulu seperti ssell (senjata boss dapat peringatan); pembongkarannya ada di battleButtons (fbattle:dw1).
    const build = (options) => weaponView.sellOneMessage(userId, weapon, { ...options, mode: 'dismantle' });
    const sent = await message.channel.send({ ...build(), allowedMentions: { parse: [] } });
    require('./sell')._internals.expireSellButtons(sent, build);
    return sent;
}

// sws = lihat shard | sws <id|cw|uw|rw|ew|mw|lw|fw> = bongkar senjata jadi shard
module.exports = {
    name: 'weaponshard',
    aliases: ['ws', 'weaponshards', 'dismantle'],
    async execute(message, args) {
        if (onCooldown(message, 'weapon')) return;
        const userId = message.author.id;
        if (!args.length) {
            cooldown.start('weapon', userId);
            const shards = await crateDb.getShards(userId);
            return reply(message, emojis.shard(), `you currently have **${fmt(shards)}** Weapon Shards! Reroll weapons with \`${cfg.PREFIX}w rr {weaponID} [passive|stat]\`.`);
        }
        const token = args[0].toLowerCase();
        cooldown.start('weapon', userId);
        const rank = weaponDb.rankFromAlias(token);
        if (rank >= 0) return dismantleRank(message, rank);
        return dismantleId(message, token);
    }
};
