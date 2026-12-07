const { send } = require('../utils');

// sping: cek latensi singkat ala OwO, mis. "🏓 | ...pong! In 43ms". Tidak butuh akun economy.
module.exports = {
    name: 'ping',
    aliases: [],
    alwaysOn: true,
    async execute(message) {
        const sent = await send(message, '🏓 | ...pong!');
        const ms = Math.max(0, sent.createdTimestamp - message.createdTimestamp);
        await sent.edit({ content: `🏓 | ...pong! In ${ms}ms`, allowedMentions: { parse: [] } }).catch(() => {});
    }
};
