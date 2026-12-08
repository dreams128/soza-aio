/* Kartu limit harian give (PNG): panel datar, avatar kotak, bar polos. */
const { ensureFont, font, canvasLib } = require('./battle/battleImage');

const SCALE = 2;
const W = 460;
const H = 232;
const fmt = (n) => Math.max(0, Math.round(Number(n) || 0)).toLocaleString('en-US');

function fitText(ctx, text, maxWidth) {
    let t = String(text);
    while (ctx.measureText(t).width > maxWidth && t.length > 3) t = t.slice(0, -2) + '…';
    return t;
}

/** { name, username, avatarURL, level, sent, sendLimit, received, receiveLimit, resetText } -> Buffer PNG */
async function renderLimitCard({ name, username, avatarURL, level, sent, sendLimit, received, receiveLimit, resetText }) {
    ensureFont();
    const { createCanvas, loadImage } = canvasLib();
    let avatar = null;
    if (avatarURL) {
        avatar = await Promise.race([
            loadImage(avatarURL),
            new Promise((resolve) => setTimeout(() => resolve(null), 4000))
        ]).catch(() => null);
    }
    const canvas = createCanvas(W * SCALE, H * SCALE);
    const ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);

    // panel polos
    ctx.fillStyle = '#14242f';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#3d5a6e';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);

    // avatar kotak
    const AV = 48, ax = 20, ay = 18;
    if (avatar) ctx.drawImage(avatar, ax, ay, AV, AV);
    else { ctx.fillStyle = '#2b4254'; ctx.fillRect(ax, ay, AV, AV); }

    // nama, username, level
    const tx = ax + AV + 14;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = font(20, 'bold');
    ctx.fillText(fitText(ctx, name, W - tx - 100), tx, 40);
    ctx.fillStyle = '#9db4c3';
    ctx.font = font(14, 'normal');
    ctx.fillText(fitText(ctx, `@${username}`, W - tx - 100), tx, 60);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = font(18, 'bold');
    ctx.fillText(`LVL ${fmt(level)}`, W - 20, 40);

    const row = (label, used, limit, y) => {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = font(16, 'bold');
        ctx.fillText(label, 20, y);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#9db4c3';
        ctx.font = font(15, 'normal');
        ctx.fillText(`${fmt(used)} / ${fmt(limit)}`, W - 20, y);

        const bx = 20, bw = W - 40, by = y + 8, bh = 14;
        ctx.strokeStyle = '#6f8da1';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
        const ratio = limit > 0 ? Math.max(0, Math.min(1, used / limit)) : 0;
        if (used > 0) {
            ctx.fillStyle = used >= limit ? '#ff0000' : '#7ab8f5';
            ctx.fillRect(bx + 2, by + 2, Math.max(2, (bw - 4) * ratio), bh - 4);
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = '#9db4c3';
        ctx.font = font(13, 'normal');
        ctx.fillText(`${fmt(Math.max(0, limit - used))} left`, 20, by + bh + 16);
    };
    row('Send', sent, sendLimit, 100);
    row('Receive', received, receiveLimit, 168);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#9db4c3';
    ctx.font = font(13, 'normal');
    ctx.fillText(`Resets in ${resetText}`, W - 20, 192 + 6 + 16 - 0);

    return canvas.toBuffer('image/png');
}

module.exports = { renderLimitCard };
