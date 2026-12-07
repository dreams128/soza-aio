const { EmbedBuilder, PermissionsBitField } = require('discord.js');
const { getInteractionGif } = require('../utils/gifPool');

// Prefix teks untuk semua aksi /gif-interactions, contoh:
//   soza hug @user   |   soza pat <reply ke pesan>   |   soza hug (tanpa target = ke diri sendiri)
// Prefix pendek "s" juga bisa, dengan atau tanpa spasi: shug @user  |  s hug @user
const SLASH_COMMAND_NAME = 'gif-interactions';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "soza hug" / "s hug" (spasi wajib untuk "soza", boleh tanpa spasi untuk "s": shug).
const MATCHER = new RegExp(`^(?:soza\\s+|s\\s*)([a-z]+)(?:\\s+([\\s\\S]*))?$`, 'i');

function verbFor(action) {
    if (action === 'handhold') return 'holds hands with';
    if (action === 'highfive') return 'high fives';
    if (action === 'kiss') return 'kisses';
    if (action.endsWith('h')) return `${action}es`;
    return `${action}s`;
}

async function resolveTarget(message, args) {
    // 1) mention  2) ID  3) reply ke pesan orang lain
    const mentioned = message.mentions.users.first();
    if (mentioned) return mentioned;

    const idArg = args.find((a) => /^\d{17,20}$/.test(a));
    if (idArg) {
        const user = await message.client.users.fetch(idArg).catch(() => null);
        if (user) return user;
    }

    if (message.reference?.messageId) {
        const replied = await message.channel.messages.fetch(message.reference.messageId).catch(() => null);
        if (replied?.author) return replied.author;
    }
    return null;
}

module.exports = {
    name: 'messageCreate',
    async execute(message, client) {
        if (message.author.bot || !message.guild || !message.content) return;

        const content = message.content.trim();
        // Cepat abaikan pesan yang jelas bukan command (sebelum menyentuh database).
        if (content.length > 200) return;
        const match = MATCHER.exec(content);
        if (!match) return;

        const action = match[1].toLowerCase();
        const { interactions } = require('../commands/media/gifs2');
        if (!Object.prototype.hasOwnProperty.call(interactions, action)) return;

        // Tanpa spasi ("sfight") bentrok dengan command fun economy bernama sama: biarkan fun economy yang jalan.
        // Dengan spasi ("s fight") atau "soza fight" aksinya tetap jalan.
        if (/^s[a-z]/i.test(content) && !/^soza\s/i.test(content)) {
            const { commands } = require('../funeconomy');
            if (commands.has(action)) return;
        }

        const me = message.guild.members.me || await message.guild.members.fetchMe().catch(() => null);
        const perms = me && message.channel.permissionsFor?.(me);
        if (!perms?.has([PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages])) return;
        if (!perms.has(PermissionsBitField.Flags.EmbedLinks)) {
            return message.reply('❌ I need the **Embed Links** permission for this command.').catch(() => {});
        }

        // Hormati /manage-commands (nonaktifkan seluruh gif-interactions atau satu subcommand).
        try {
            const DisabledCommand = require('../models/commands/DisabledCommands');
            const disabled = await DisabledCommand.find({
                guildId: message.guild.id,
                commandName: SLASH_COMMAND_NAME,
                $or: [{ subcommandName: null }, { subcommandName: { $exists: false } }, { subcommandName: action }],
            }).limit(1).lean();
            if (disabled.length) {
                return message.reply({
                    content: `❌ This command (${SLASH_COMMAND_NAME} ${action}) is disabled in this server.`,
                    allowedMentions: { repliedUser: false },
                }).catch(() => {});
            }
        } catch (error) {
            console.error('[INTERACTION-PREFIX] Disabled-command lookup failed; continuing:', error.message);
        }

        const args = (match[2] || '').trim().split(/\s+/).filter(Boolean);

        // Prefix pendek "s" rawan salah tangkap obrolan biasa ("spoke to him", "spat out"): hanya jalan kalau setelah aksi
        // tidak ada teks lain selain tag/ID orang.
        if (!/^soza\s/i.test(content) && !args.every((a) => /^<@!?\d+>$|^\d{17,20}$/.test(a))) return;

        const sender = message.author;
        const target = await resolveTarget(message, args);

        try {
            await message.channel.sendTyping().catch(() => {});
            const gif = await getInteractionGif(action, message.guild.id, interactions[action].func);

            const description = !target || target.id === sender.id
                ? `${sender} ${verbFor(action)} themselves!`
                : `${sender} ${verbFor(action)} ${target}!`;

            const embed = new EmbedBuilder()
                .setColor('#82DCFF')
                .setDescription(description)
                .setImage(gif)
                .setTimestamp();

            await message.reply({ embeds: [embed], allowedMentions: { repliedUser: false, users: target ? [target.id] : [] } });
        } catch (error) {
            console.error('[INTERACTION-PREFIX] Error:', error);
            message.reply({
                content: 'Something went wrong while performing the interaction.',
                allowedMentions: { repliedUser: false },
            }).catch(() => {});
        }
    },
};