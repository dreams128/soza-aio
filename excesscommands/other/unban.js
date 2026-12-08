const { allowed, reply, reasonText, DEFAULT_REASON, PermissionFlagsBits } = require('../../utils/prefixModeration');

// .unban <ID> [alasan]. Alasan opsional.
module.exports = {
    description: 'Unban a user by ID: .unban <id> [reason]',
    async execute(message, args) {
        if (!message.guild || !message.member) return;
        if (!(await allowed(message, PermissionFlagsBits.BanMembers, 'Ban Members'))) return;
        if (!message.guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)) {
            return reply(message, 'I need the **Ban Members** permission for this command.');
        }

        const id = (args[0] || '').replace(/[<@!>]/g, '');
        if (!/^\d{17,20}$/.test(id)) return reply(message, 'Give the user ID to unban.\nUsage: `.unban <id> [reason]`');
        const reason = reasonText(args.slice(1)) || DEFAULT_REASON;

        let ban;
        try {
            ban = await message.guild.bans.fetch(id);
        } catch {
            return reply(message, 'That user is not banned.');
        }
        try {
            await message.guild.members.unban(id, `${reason} | Unbanned by ${message.author.tag}`);
        } catch (error) {
            console.error('Prefix unban error:', error);
            return reply(message, `Failed to unban **${ban.user.tag}**.`);
        }
        await reply(message, `**${ban.user.tag}** has been unbanned.\n**Reason:** ${reason}`);
        const { logModerationAction } = require('../../commands/moderation/member');
        await logModerationAction('unban', message.author, ban.user, reason, message.guild, { previousReason: ban.reason || undefined });
    }
};
