const { PermissionFlagsBits } = require('discord.js');

// Dipakai ban/kick/timeout/untimeout/unban versi prefix (".ban @user alasan").
// Izin: pemilik server, permission Administrator, atau permission Discord yang sesuai commandnya
// (kick = Kick Members, ban/unban = Ban Members, timeout/untimeout = Timeout Members).

const NOMENTION = { parse: [], repliedUser: false };
const DEFAULT_REASON = 'No reason provided';
const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000; // batas Discord: 28 hari
const UNITS = { s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 };

const reply = (message, content) => message.reply({ content, allowedMentions: NOMENTION });

/** True kalau pengirim boleh memakai command ini. Kalau tidak, balas singkat (dihapus setelah 5 detik) dan return false. */
async function allowed(message, permission, permissionName) {
    const member = message.member;
    if (message.author.id === message.guild?.ownerId) return true;
    if (member?.permissions.has(PermissionFlagsBits.Administrator)) return true;
    if (permission && member?.permissions.has(permission)) return true;
    const sent = await reply(message, `You need the **${permissionName}** permission to use this command.`).catch(() => null);
    if (sent) setTimeout(() => sent.delete().catch(() => {}), 5000);
    return false;
}

/** Ambil target dari mention, ID, atau reply (urutan itu). Return { user, rest } dengan rest = sisa argumen (alasan, dll). */
async function resolveTarget(message, args) {
    const rest = [...args];
    let userId = null;

    const first = rest[0] || '';
    const mention = first.match(/^<@!?(\d{17,20})>$/);
    if (mention) { userId = mention[1]; rest.shift(); }
    else if (/^\d{17,20}$/.test(first)) { userId = first; rest.shift(); }
    else if (message.reference?.messageId) {
        const replied = await message.channel.messages.fetch(message.reference.messageId).catch(() => null);
        if (replied?.author) userId = replied.author.id;
    }
    if (!userId) return { user: null, rest };

    const user = message.mentions.users.get(userId)
        || await message.client.users.fetch(userId).catch(() => null);
    return { user, rest };
}

/** Moderator tidak boleh menindak orang dengan role yang sama/lebih tinggi (kecuali pemilik server). */
function outranks(message, targetMember) {
    if (!targetMember) return true;
    if (message.author.id === message.guild.ownerId) return true;
    return message.member.roles.highest.comparePositionTo(targetMember.roles.highest) > 0;
}

/**
 * Pemeriksaan umum: izin moderator, izin bot, dan target valid. Return { user, member, rest } atau null (balasan sudah dikirim).
 * `needMember` true = target harus ada di server (kick/timeout); ban boleh lewat ID walau sudah keluar.
 */
async function prepare(message, args, { botPermission, botPermissionName, usage, needMember = true }) {
    if (!message.guild || !message.member) return null;
    if (!(await allowed(message, botPermission, botPermissionName))) return null;

    if (!message.guild.members.me?.permissions.has(botPermission)) {
        await reply(message, `I need the **${botPermissionName}** permission for this command.`);
        return null;
    }

    const { user, rest } = await resolveTarget(message, args);
    if (!user) {
        await reply(message, `Mention a member, give a user ID, or reply to their message.\nUsage: \`${usage}\``);
        return null;
    }
    if (user.id === message.author.id) { await reply(message, 'You cannot do that to yourself.'); return null; }
    if (user.id === message.client.user.id) { await reply(message, 'I cannot do that to myself.'); return null; }
    if (user.id === message.guild.ownerId) { await reply(message, 'You cannot do that to the server owner.'); return null; }

    const member = await message.guild.members.fetch(user.id).catch(() => null);
    if (!member && needMember) { await reply(message, `**${user.tag}** is not in this server.`); return null; }
    if (!outranks(message, member)) {
        await reply(message, 'You cannot do that to someone with the same or a higher role than you.');
        return null;
    }
    return { user, member, rest };
}

/** "10m", "2h", "1d", "1w", "30s". Return ms atau null. */
function parseDuration(text) {
    const match = /^(\d+)([smhdw])$/i.exec(String(text || ''));
    if (!match) return null;
    return Number(match[1]) * UNITS[match[2].toLowerCase()];
}

const reasonText = (rest) => rest.join(' ').trim() || DEFAULT_REASON;

module.exports = { prepare, allowed, reply, parseDuration, reasonText, resolveTarget, DEFAULT_REASON, MAX_TIMEOUT_MS, PermissionFlagsBits };
