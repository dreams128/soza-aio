const { prepare, reply, reasonText, PermissionFlagsBits } = require('../../utils/prefixModeration');

// .ban @user [alasan]  |  .ban <ID> [alasan]  |  (reply) .ban [alasan]. Alasan opsional.
module.exports = {
    description: 'Ban a member: .ban @user [reason]',
    async execute(message, args) {
        const ready = await prepare(message, args, {
            botPermission: PermissionFlagsBits.BanMembers, botPermissionName: 'Ban Members', usage: '.ban @user [reason]', needMember: false
        });
        if (!ready) return;
        const { user, member, rest } = ready;
        const reason = reasonText(rest);

        if (member && !member.bannable) return reply(message, `I cannot ban **${user.tag}**. Check my role position.`);
        try {
            await message.guild.members.ban(user.id, { reason: `${reason} | Banned by ${message.author.tag}` });
        } catch (error) {
            console.error('Prefix ban error:', error);
            return reply(message, `Failed to ban **${user.tag}**.`);
        }
        await reply(message, `**${user.tag}** has been banned.\n**Reason:** ${reason}`);
        const { logModerationAction } = require('../../commands/moderation/member');
        await logModerationAction('ban', message.author, user, reason, message.guild, { days: 0 });
    }
};
