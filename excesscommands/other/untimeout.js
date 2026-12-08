const { prepare, reply, reasonText, PermissionFlagsBits } = require('../../utils/prefixModeration');

// .untimeout @user [alasan]  |  .untimeout <ID>  |  (reply) .untimeout. Alasan opsional.
module.exports = {
    description: 'Remove a timeout: .untimeout @user [reason]',
    async execute(message, args) {
        const ready = await prepare(message, args, {
            botPermission: PermissionFlagsBits.ModerateMembers, botPermissionName: 'Timeout Members', usage: '.untimeout @user [reason]'
        });
        if (!ready) return;
        const { user, member, rest } = ready;
        const reason = reasonText(rest);

        const until = member.communicationDisabledUntilTimestamp;
        if (!until || until < Date.now()) return reply(message, `**${user.tag}** is not timed out.`);
        try {
            await member.timeout(null, `${reason} | Timeout removed by ${message.author.tag}`);
        } catch (error) {
            console.error('Prefix untimeout error:', error);
            return reply(message, `Failed to remove the timeout of **${user.tag}**.`);
        }
        await reply(message, `Timeout removed for **${user.tag}**.\n**Reason:** ${reason}`);
        const { logModerationAction } = require('../../commands/moderation/member');
        await logModerationAction('removetimeout', message.author, user, reason, message.guild, { previousTimeout: until });
    }
};
