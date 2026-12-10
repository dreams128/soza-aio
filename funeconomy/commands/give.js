const cfg = require('../config');
const Economy = require('../../models/funeconomy/economy');
const Registration = require('../../models/funeconomy/registration');
const { fmt, displayName, send, sendTemporaryError, errorLine, isAmountToken, parseAmount } = require('../utils');
const { escapeMarkdown, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const emojis = require('../customEmoji');
const Level = require('../../models/funeconomy/level');
const GiveLimit = require('../../models/funeconomy/giveLimit');
const { limitsForLevel } = require('../giveLimits');
const { dayNumber } = require('./daily')._internals;

// Pesan limit: kalau sudah habis, singkat seperti OwO; kalau masih ada sisa, tampilkan sisanya.
const sendLimitText = (left) => left <= 0
    ? `you cannot send any more ${cfg.CASH_NAME} today.`
    : `you can only send **${fmt(left)}** more ${cfg.CASH_NAME} today!`;
const receiveLimitText = (targetName, left) => left <= 0
    ? `**${targetName}** cannot receive any more ${cfg.CASH_NAME} today.`
    : `**${targetName}** can only receive **${fmt(left)}** more ${cfg.CASH_NAME} today!`;

module.exports = {
    name: 'give',
    aliases: ['send'],
    async execute(message, args, client) {
        const senderId = message.author.id;
        const name = displayName(message);
        const usage = errorLine(name, `wrong arguments! Usage: \`${cfg.PREFIX}give @user <amount|all>\``);

        // Cari target (mention atau ID) dan jumlah di argumen mana pun
        let target = message.mentions.users.first() || null;
        let amountToken = null;
        for (const token of args) {
            if (/^<@!?\d+>$/.test(token)) continue;
            if (!target && /^\d{17,20}$/.test(token)) {
                target = await client.users.fetch(token).catch(() => null);
                if (!target) return send(message, errorLine(name, 'I could not find that user!'));
            } else if (amountToken === null && isAmountToken(token)) {
                amountToken = token;
            } else {
                return send(message, usage);
            }
        }
        if (!target || amountToken === null) return send(message, usage);

        if (target.bot) return send(message, errorLine(name, "you can't give bots any " + cfg.CASH_NAME + '!'));
        if (target.id === senderId) return send(message, errorLine(name, `you can't give ${cfg.CASH_NAME} to yourself!`));

        const targetName = escapeMarkdown(message.guild.members.cache.get(target.id)?.displayName ?? target.username);
        if (!(await Registration.isRegistered(target.id))) {
            return send(message, errorLine(name, `**${targetName}** hasn't registered yet! They need to use any economy command first.`));
        }

        const balance = await Economy.getCash(senderId);
        const amount = parseAmount(amountToken, balance);
        if (!Number.isSafeInteger(amount) || amount < 1) {
            return sendTemporaryError(message, errorLine(name, `you don't have enough ${cfg.CASH_NAME}!`));
        }

        // Limit harian give (pengirim dan penerima, sesuai level masing-masing)
        const day = dayNumber();
        const [senderProfile, targetProfile, senderUse, targetUse] = await Promise.all([
            Level.getProfile(senderId), Level.getProfile(target.id),
            GiveLimit.getUsage(senderId, day), GiveLimit.getUsage(target.id, day)
        ]);
        const sendLimit = limitsForLevel(senderProfile?.level ?? 1).send;
        const receiveLimit = limitsForLevel(targetProfile?.level ?? 1).receive;
        const sendLeft = Math.max(0, sendLimit - senderUse.sent);
        const receiveLeft = Math.max(0, receiveLimit - targetUse.received);
        if (amount > sendLeft) {
            return send(message, errorLine(name, sendLimitText(sendLeft)));
        }
        if (amount > receiveLeft) {
            return send(message, errorLine(name, receiveLimitText(targetName, receiveLeft)));
        }
        // Konfirmasi dulu (seperti OwO): tombol Confirm / Cancel, hanya pengirim yang bisa menekan
        const checkE = emojis.get('check');
        const crossE = emojis.get('cross');
        const buildButtons = (disabled) => new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('give:confirm').setLabel('Confirm').setEmoji(emojis.button(checkE)).setStyle(ButtonStyle.Success).setDisabled(disabled),
            new ButtonBuilder().setCustomId('give:cancel').setLabel('Cancel').setEmoji(emojis.button(crossE)).setStyle(ButtonStyle.Danger).setDisabled(disabled)
        );
        const buildEmbed = (color) => ({
            color,
            author: { name: `${name}, you are about to give ${cfg.CASH_NAME} to ${targetName}` },
            description: `To confirm this transaction, click ${checkE} Confirm.\nTo cancel this transaction, click ${crossE} Cancel.\n\n`
                + `⚠️ *It is against our rules to trade ${cfg.CASH_NAME} for anything of monetary value. This includes real money, crypto, nitro, or anything similar. You will be **banned** for doing so.*\n\n`
                + `<@${senderId}> will give <@${target.id}>:\n\`\`\`\n${fmt(amount)} ${cfg.CASH_NAME}\n\`\`\``,
            timestamp: new Date().toISOString()
        });
        const prompt = await message.channel.send({
            embeds: [buildEmbed(0x7ab8f5)], components: [buildButtons(false)], allowedMentions: { parse: [] }
        });

        const collector = prompt.createMessageComponentCollector({ time: 2 * 60 * 1000 });
        let finished = false;
        collector.on('collect', async (interaction) => {
            if (interaction.user.id !== senderId) {
                return interaction.reply({ content: 'This is not your transaction!', ephemeral: true }).catch(() => {});
            }
            if (finished) return interaction.deferUpdate().catch(() => {});
            finished = true;
            collector.stop('done');

            if (interaction.customId === 'give:cancel') {
                return interaction.update({
                    content: `${crossE} | **${name}** declined the transaction`,
                    embeds: [buildEmbed(0xff0000)], components: [buildButtons(true)], allowedMentions: { parse: [] }
                }).catch(() => {});
            }

            try {
                const fail = async (text) => interaction.update({
                    content: errorLine(name, text), embeds: [], components: [], allowedMentions: { parse: [] }
                }).catch(() => {});
                // Hitung ulang limit dan saldo saat konfirmasi
                const day2 = dayNumber();
                const [sp, tp, su, tu] = await Promise.all([
                    Level.getProfile(senderId), Level.getProfile(target.id),
                    GiveLimit.getUsage(senderId, day2), GiveLimit.getUsage(target.id, day2)
                ]);
                const sLimit = limitsForLevel(sp?.level ?? 1).send;
                const rLimit = limitsForLevel(tp?.level ?? 1).receive;
                if (amount > Math.max(0, sLimit - su.sent)) return fail(sendLimitText(sLimit - su.sent));
                if (amount > Math.max(0, rLimit - tu.received)) return fail(receiveLimitText(targetName, rLimit - tu.received));
                if (!(await GiveLimit.reserve(senderId, 'sent', amount, sLimit, day2))) return fail(sendLimitText(0));
                if (!(await GiveLimit.reserve(target.id, 'received', amount, rLimit, day2))) {
                    await GiveLimit.release(senderId, 'sent', amount, day2).catch(() => {});
                    return fail(receiveLimitText(targetName, 0));
                }

                const undo = async () => {
                    await GiveLimit.release(senderId, 'sent', amount, day2).catch(() => {});
                    await GiveLimit.release(target.id, 'received', amount, day2).catch(() => {});
                };
                // Kurangi atomik dulu; kalau gagal menambah ke penerima, kembalikan ke pengirim
                const debited = await Economy.deduct(senderId, amount);
                if (!debited) {
                    await undo();
                    return fail(`you don't have enough ${cfg.CASH_NAME}!`);
                }
                try {
                    await Economy.add(target.id, amount);
                } catch (error) {
                    await undo();
                    await Economy.add(senderId, amount).catch((refundError) =>
                        console.error('[FUNECONOMY] Could not refund failed give:', refundError));
                    throw error;
                }
                return interaction.update({
                    content: `${cfg.EMOJI.GIVE} | **${name}** sent ${cfg.CASH_EMOJI} **${fmt(amount)}** to **${targetName}**!`,
                    embeds: [], components: [], allowedMentions: { parse: [] }
                }).catch(() => {});
            } catch (error) {
                console.error('[FUNECONOMY] give confirm failed:', error);
                return interaction.update({ content: errorLine(name, 'something went wrong!'), embeds: [], components: [] }).catch(() => {});
            }
        });
        collector.on('end', (_collected, reason) => {
            if (reason === 'done') return;
            // 2 menit tidak ditekan: embed jadi abu-abu dan tombol mati, tanpa teks di atas embed
            prompt.edit({
                content: '',
                embeds: [buildEmbed(0x4f545c)], components: [buildButtons(true)], allowedMentions: { parse: [] }
            }).catch(() => {});
        });
    }
};
