const cfg = require('../config');
const Level = require('../../models/funeconomy/level');
const GiveLimit = require('../../models/funeconomy/giveLimit');
const { limitsForLevel } = require('../giveLimits');
const { dayNumber, msUntilReset } = require('./daily')._internals;
const { AttachmentBuilder } = require('discord.js');
const { fmt, displayName, send, formatDuration } = require('../utils');

// slimit: kartu gambar limit harian give (kirim dan terima) sesuai level.
module.exports = {
    name: 'limit',
    aliases: ['limits'],
    async execute(message) {
        const userId = message.author.id;
        const name = displayName(message);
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
                name, username: message.author.username,
                avatarURL: message.author.displayAvatarURL({ extension: 'png', size: 256 }),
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
