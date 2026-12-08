const { prepare, reply, parseDuration, reasonText, MAX_TIMEOUT_MS, PermissionFlagsBits } = require('../../utils/prefixModeration');

const DEFAULT_DURATION = '10m';

// .timeout @user [durasi] [alasan]. Durasi: 30s, 10m, 2h, 1d, 1w (bawaan 10m, maksimal 28d). Durasi dan alasan opsional.
//   .timeout @user            -> 10 menit
//   .timeout @user 1h         -> 1 jam
//   .timeout @user 1h spam    -> 1 jam, alasan "spam"
//   .timeout @user spam       -> 10 menit, alasan "spam"
module.exports = {
    description: 'Timeout a member: .timeout @user [10m|1h|1d] [reason]',
    async execute(message, args) {
        const ready = await prepare(message, args, {
            botPermission: PermissionFlagsBits.ModerateMembers, botPermissionName: 'Timeout Members', usage: '.timeout @user [duration] [reason]'
        });
        if (!ready) return;
        const { user, member, rest } = ready;

        let durationText = DEFAULT_DURATION;
        let duration = parseDuration(durationText);
        if (rest.length && parseDuration(rest[0])) {
            durationText = rest.shift().toLowerCase();
            duration = parseDuration(durationText);
        }
        const reason = reasonText(rest);

        if (duration < 1000 || duration > MAX_TIMEOUT_MS) {
            return reply(message, 'Timeout must be between **1 second** and **28 days**.');
        }
        if (!member.moderatable) return reply(message, `I cannot timeout **${user.tag}**. Check my role position.`);
        try {
            await member.timeout(duration, `${reason} | Timed out by ${message.author.tag}`);
        } catch (error) {
            console.error('Prefix timeout error:', error);
            return reply(message, `Failed to timeout **${user.tag}**.`);
        }
        await reply(message, `**${user.tag}** has been timed out for **${durationText}** (ends <t:${Math.floor((Date.now() + duration) / 1000)}:R>).\n**Reason:** ${reason}`);
        const { logModerationAction } = require('../../commands/moderation/member');
        await logModerationAction('timeout', message.author, user, reason, message.guild, { duration: durationText, durationMs: duration });
    }
};
