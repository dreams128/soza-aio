const { prepare, reply, reasonText, PermissionFlagsBits } = require('../../utils/prefixModeration');

// .kick @user [alasan]  |  .kick <ID> [alasan]  |  (reply) .kick [alasan]. Alasan opsional.
module.exports = {
    description: 'Kick a member: .kick @user [reason]',
    async execute(message, args) {
        const ready = await prepare(message, args, {
            botPermission: PermissionFlagsBits.KickMembers, botPermissionName: 'Kick Members', usage: '.kick @user [reason]'
        });
        if (!ready) return;
        const { user, member, rest } = ready;
        const reason = reasonText(rest);

        if (!member.kickable) return reply(message, `I cannot kick **${user.tag}**. Check my role position.`);
        try {
            await member.kick(`${reason} | Kicked by ${message.author.tag}`);
        } catch (error) {
            console.error('Prefix kick error:', error);
            return reply(message, `Failed to kick **${user.tag}**.`);
        }
        await reply(message, `**${user.tag}** has been kicked.\n**Reason:** ${reason}`);
        const { logModerationAction } = require('../../commands/moderation/member');
        await logModerationAction('kick', message.author, user, reason, message.guild);
    }
};
