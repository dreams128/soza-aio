const cfg = require('../config');
const Level = require('../../models/funeconomy/level');
const GiveLimit = require('../../models/funeconomy/giveLimit');
const { limitsForLevel } = require('../giveLimits');
const { dayNumber, msUntilReset } = require('./daily')._internals;
const { AttachmentBuilder } = require('discord.js');
const Registration = require('../../models/funeconomy/registration');
const { fmt, displayName, send, errorLine, formatDuration } = require('../utils');

// slimit [@user]: kartu gambar limit harian give (kirim dan terima) sesuai level.
module.exports = {
    name: 'limit',
    aliases: ['limits'],
    async execute(message, args, client) {
        const selfName = displayName(message);
        let target = message.mentions.users.first() || null;
        const idArg = args.find((arg) => /^\d{17,20}$/.test(arg));
        if (!target && idArg) target = await client.users.fetch(idArg).catch(() => null);
        if (args.length > 0 && !target) {
            return send(message, errorLine(selfName, `wrong arguments! Usage: \`${cfg.PREFIX}limit [@user]\``));
        }
        target = target || message.author;
        if (target.bot) return send(message, errorLine(selfName, "bots don't have a limit!"));
        const userId = target.id;
        const member = message.guild?.members.cache.get(userId);
        const name = target.id === message.author.id ? selfName : displayName({ member, author: target });
        if (target.id !== message.author.id && !(await Registration.isRegistered(userId))) {
            return send(message, errorLine(selfName, `**${name}** hasn't registered yet! They need to use any economy command first.`));
        }
        const day = dayNumber();
        const [profile, usage] = await Promise.all([Level.getProfile(userId), GiveLimit.getUsage(userId, day)]);
        const level = profile?.level ?? 1;
        const limits = limitsForLevel(level);
        const sendLeft = Math.max(0, limits.send - usage.sent);
        const receiveLeft = Math.max(0, limits.receive - usage.received);
        const reset = formatDuration(msUntilReset());

        try {
            const { renderLimitCard } = require('../limitCard');
            const buffer = await renderLimitCard({
                name, username: target.username,
                avatarURL: target.displayAvatarURL({ extension: 'png', size: 256 }),
                level, sent: usage.sent, sendLimit: limits.send,
                received: usage.received, receiveLimit: limits.receive, resetText: reset
            });
            return message.channel.send({ files: [new AttachmentBuilder(buffer, { name: 'limit.png' })], allowedMentions: { parse: [] } });
        } catch (error) {
            console.error('[FUNECONOMY] limit card failed:', error);
            return send(message, `**${name}'s ${cfg.CASH_NAME} limits** (Level ${fmt(level)})\n`
                + `Send: ${cfg.CASH_EMOJI} ${fmt(usage.sent)} / ${fmt(limits.send)} (${fmt(sendLeft)} left)\n`
                + `Receive: ${cfg.CASH_EMOJI} ${fmt(usage.received)} / ${fmt(limits.receive)} (${fmt(receiveLeft)} left)\n`
                + `Resets in ${reset}`);
        }
    }
};
