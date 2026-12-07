const { escapeMarkdown } = require('discord.js');
const cfg = require('../config');
const Economy = require('../../models/funeconomy/economy');
const Blackjack = require('../../models/funeconomy/blackjack');
const bj = require('../blackjack');
const cooldown = require('../cooldown');
const {
    send, sendTemporaryError, sendEmbed, canEmbed, resolveBet, errorLine,
    acquireGambleLock, releaseGambleLock, onCooldown
} = require('../utils');

const DUPLICATE_KEY = 11000;

/** Kirim (atau kirim ulang) pesan game yang sedang berjalan dan catat pesannya. */
async function sendGame(message, game, client, resuming = false) {
    const name = escapeMarkdown(message.author.username);
    const avatar = message.author.displayAvatarURL();
    // Pesan baru: semua kartu yang terlihat tampil dengan flip.
    const flip = { player: 0, dealer: 0 };
    const sent = await sendEmbed(message, bj.render(game, { name, avatar, flip, resuming }), bj.buttons(game.userId));
    await Blackjack.updateOne(
        { userId: game.userId },
        { $set: { channelId: message.channel.id, messageId: sent.id } }
    );
}

module.exports = {
    name: 'bj',
    aliases: ['blackjack'],
    async execute(message, args, client) {
        const userId = message.author.id;
        const name = escapeMarkdown(message.author.username);

        if (!canEmbed(message)) {
            return send(message, errorLine(name, 'I need the **Embed Links** permission in this channel to play blackjack!'));
        }
        if (!acquireGambleLock(userId, 'blackjack')) return;

        try {
            await bj.ensureLoaded(client);
            // Game belum selesai? Lanjutkan di pesan baru (seperti OwO: "retype the command to resume").
            const existing = await Blackjack.findOne({ userId }).lean();
            if (existing) {
                await bj.retireOldMessage(client, existing);
                if (existing.outcome) {
                    const result = await bj.finish(userId, existing, existing.outcome);
                    if (!result) return;
                    return sendEmbed(message, bj.render(existing, {
                        name,
                        avatar: message.author.displayAvatarURL(),
                        result
                    }));
                }
                return sendGame(message, existing, client, true);
            }

            const balance = await Economy.getBetBalance(userId);
            const { bet, error, insufficientBalance } = resolveBet(args[0], balance);
            if (error) {
                const reply = errorLine(name, error);
                return insufficientBalance
                    ? sendTemporaryError(message, reply)
                    : send(message, reply);
            }

            if (onCooldown(message, 'bj')) return;

            const deck = bj.newDeck();
            const game = {
                userId, bet,
                player: [deck.pop(), deck.pop()],
                dealer: [deck.pop(), deck.pop()],
                deck
            };

            // Buat dokumen game dulu (unik per user), baru potong saldo.
            try {
                await Blackjack.create({ ...game, channelId: message.channel.id });
            } catch (error) {
                if (error?.code === DUPLICATE_KEY) return; // command lain baru saja membuat game
                throw error;
            }

            const debited = await Economy.deductBet(userId, bet);
            if (!debited) {
                await Blackjack.deleteOne({ userId });
                return sendTemporaryError(message, errorLine(name, `you don't have enough ${cfg.CASH_NAME}!`));
            }

            cooldown.start('bj', userId);

            // Blackjack alami (As + 10) di tangan siapa pun mengakhiri game langsung.
            if (bj.isNatural(game.player) || bj.isNatural(game.dealer)) {
                const outcome = bj.isNatural(game.player) && bj.isNatural(game.dealer) ? 'push'
                    : bj.isNatural(game.player) ? 'win' : 'lose';
                const result = await bj.finish(userId, game, outcome);
                const embed = bj.render(game, {
                    name,
                    avatar: message.author.displayAvatarURL(),
                    result: result || undefined,
                    flip: { player: 0, dealer: 0 }
                });
                return sendEmbed(message, embed);
            }

            return sendGame(message, game, client);
        } finally {
            releaseGambleLock(userId, 'blackjack');
        }
    }
};