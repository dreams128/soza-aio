const cfg = require('../config');
const { backfillGuild } = require('../../models/funeconomy/ranking');
const cooldown = require('../cooldown');
const { send, errorLine, displayName, onCooldown } = require('../utils');
const leaderboard = require('../leaderboardView');
const top = require('../topCategories');

// Leaderboard ala OwO (menu kategori). Contoh: srank | srank global | srank cash | srank level global
module.exports = {
    name: 'leaderboard',
    aliases: ['rank', 'ranking'],
    async execute(message, args, client) {
        const name = displayName(message);
        let scope = cfg.RANK.DEFAULT_SCOPE;
        let category = null;
        for (const raw of args) {
            const token = raw.toLowerCase();
            if (token === 'global' || token === 'g') scope = 'global';
            else if (top.resolveCategory(token)) category = top.resolveCategory(token);
            else return send(message, errorLine(name, `wrong arguments! Usage: \`${cfg.PREFIX}rank [category] [global]\``));
        }
        if (onCooldown(message, 'lb')) return;

        if (scope === 'guild') await backfillGuild(message.guild);
        cooldown.start('lb', message.author.id);
        return leaderboard.send(message, client, scope, category);
    }
};
