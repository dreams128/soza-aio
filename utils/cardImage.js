// Ambil gambar dari pesan untuk wallpaper kartu: lampiran pesan, lampiran pesan yang di-reply,
// atau link gambar Discord (cdn.discordapp.com / media.discordapp.net).
const axios = require('axios');

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const DISCORD_CDN = new Set(['cdn.discordapp.com', 'media.discordapp.net']);

async function findImage(message, arg) {
    const own = message.attachments?.first();
    if (own) return { url: own.url, type: own.contentType, size: own.size };
    if (message.reference?.messageId) {
        const replied = await message.fetchReference().catch(() => null);
        const att = replied?.attachments?.first();
        if (att) return { url: att.url, type: att.contentType, size: att.size };
    }
    try {
        const url = new URL(arg || '');
        if (url.protocol === 'https:' && DISCORD_CDN.has(url.hostname)) return { url: url.href, type: 'image/*', size: 0 };
    } catch { /* bukan link */ }
    return null;
}

async function download(url) {
    const { data } = await axios.get(url, { responseType: 'arraybuffer', timeout: 15000, maxContentLength: MAX_IMAGE_BYTES });
    return Buffer.from(data);
}

module.exports = { MAX_IMAGE_BYTES, findImage, download };
