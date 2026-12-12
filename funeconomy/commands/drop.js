const cfg = require('../config');
const Economy = require('../../models/funeconomy/economy');
const Drop = require('../../models/funeconomy/drop');
const GiveLimit = require('../../models/funeconomy/giveLimit');
const { dayNumber } = require('./daily')._internals;
const { fmt, displayName, send, sendTemporaryError, errorLine, isAmountToken, parseAmount, acquireGambleLock, releaseGambleLock } = require('../utils');

// Batas drop per hari (hari WIB), sama untuk semua orang
const DROP_LIMIT_PER_DAY = 5_000_000_000; // 5 miliar
const dropLimitText = (left) => left <= 0
    ? `you cannot drop any more ${cfg.CASH_NAME} today.`
    : `you can only drop **${fmt(left)}** more ${cfg.CASH_NAME} today!`;

module.exports = {
    name: 'drop',
    aliases: [],
    async execute(message, args) {
        const userId = message.author.id;
        const name = displayName(message);

        if (args.length !== 1 || !isAmountToken(args[0])) {
            return send(message, errorLine(name, `wrong arguments! Usage: \`${cfg.PREFIX}drop <amount|all>\``));
        }
        if (!acquireGambleLock(userId, 'drop')) return;

        try {
            const balance = await Economy.getCash(userId);
            const amount = parseAmount(args[0], balance);
            if (!Number.isSafeInteger(amount) || amount < 1) {
                return sendTemporaryError(message, errorLine(name, `you don't have any ${cfg.CASH_NAME} to drop!`));
            }
            if (balance < amount) return sendTemporaryError(message, errorLine(name, `you don't have enough ${cfg.CASH_NAME}!`));

            const day = dayNumber();
            const usage = await GiveLimit.getUsage(userId, day);
            const left = Math.max(0, DROP_LIMIT_PER_DAY - usage.dropped);
            if (amount > left) return send(message, errorLine(name, dropLimitText(left)));
            // Pesan limit tidak hilang otomatis (seperti give); pemakaian dicatat atomik supaya tidak bisa menembus limit lewat dua drop bersamaan
            if (!(await GiveLimit.reserve(userId, 'dropped', amount, DROP_LIMIT_PER_DAY, day))) {
                return send(message, errorLine(name, dropLimitText(0)));
            }

            const debited = await Economy.deduct(userId, amount);
            if (!debited) {
                await GiveLimit.release(userId, 'dropped', amount, day).catch(() => {});
                return sendTemporaryError(message, errorLine(name, `you don't have enough ${cfg.CASH_NAME}!`));
            }

            try {
                await Drop.create({ channelId: message.channel.id, userId, amount });
            } catch (error) {
                await GiveLimit.release(userId, 'dropped', amount, day).catch(() => {});
                await Economy.add(userId, amount).catch((e) => console.error('[FUNECONOMY] Drop refund failed:', e));
                throw error;
            }

            return send(message,
                `${cfg.EMOJI.DROP} | **${name}** dropped ${cfg.CASH_EMOJI} **${fmt(amount)}** ${cfg.CASH_NAME}! ` +
                `Type \`${cfg.PREFIX}pickup\` to grab it!`);
        } finally {
            releaseGambleLock(userId, 'drop');
        }
    }
};