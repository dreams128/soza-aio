// Kartu `sprofile` (gaya OwO): avatar, title, level, rank, XP, cash, team, about me, dan cincin pasangan.
// Fungsi di bagian atas murni (tanpa canvas) supaya bisa diuji; render canvas ada di bawah.
const W = 800;
const H = 600;
const SCALE = 2;

const THEMES = {
    synthwave: { sky: ['#1a0536', '#5b1a7a', '#0d1b5e'], sun: ['#ff3d9a', '#ff8a4c', '#ffc65a'], rock: ['#16134a', '#2a1a8a'], edge: '#50beff', grid: '#ff3cb4' },
    sunset: { sky: ['#2b0a1f', '#8a2a3c', '#3a1250'], sun: ['#ff5e3a', '#ff9a3c', '#ffd36a'], rock: ['#2a0f3a', '#5a1a5a'], edge: '#ff9a5a', grid: '#ffb15a' },
    ocean: { sky: ['#051a33', '#0f4c75', '#071a3a'], sun: ['#3bb8ff', '#6ee0ff', '#c4f3ff'], rock: ['#06254a', '#0d4d8a'], edge: '#6ee0ff', grid: '#3bb8ff' },
    forest: { sky: ['#06190f', '#17583a', '#0a2a22'], sun: ['#7dff9a', '#c6ff7a', '#fff08a'], rock: ['#0b3322', '#14663f'], edge: '#7dffb0', grid: '#52e68a' },
    sakura: { sky: ['#2b0b24', '#8a3a68', '#3a1650'], sun: ['#ff7fb0', '#ffb0cc', '#ffe0ea'], rock: ['#3a1650', '#6a2a7a'], edge: '#ffb0d6', grid: '#ff7fb0' },
    mono: { sky: ['#101014', '#34343c', '#16161b'], sun: ['#c8ccd8', '#e2e5ee', '#ffffff'], rock: ['#1c1c22', '#383842'], edge: '#b8bdcc', grid: '#9aa0b4' },
};
const DEFAULT_THEME = 'synthwave';
const LIMITS = { about: 150, title: 20 };

/* ---------- pembantu murni ---------- */

/** Teks yang aman digambar di canvas: buang emoji dan huruf khusus (font bergaya) yang tampil sebagai kotak. */
function renderable(text) {
    return String(text ?? '')
        .replace(/<a?:\w+:\d+>/g, '')
        .replace(/[\p{Extended_Pictographic}️‍]/gu, '')
        .replace(/[^ -ɏ‐-‧‰-⁞]/gu, '')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Nama untuk kartu: pakai display name kalau bisa digambar, kalau kosong pakai username. */
const cardName = (displayName, username) => renderable(displayName) || renderable(username) || 'Unknown';

/** "#fff" / "ffffff" / "#A1B2C3" -> "#a1b2c3"; selain itu null. */
function parseAccent(input) {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(input || '').trim());
    if (!m) return null;
    const hex = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
    return `#${hex.toLowerCase()}`;
}

function shortNum(n) {
    const v = Number(n) || 0;
    if (v >= 1e12) return `${+(v / 1e12).toFixed(2)}T`;
    if (v >= 1e9) return `${+(v / 1e9).toFixed(2)}B`;
    if (v >= 1e6) return `${+(v / 1e6).toFixed(2)}M`;
    if (v >= 1e3) return `${+(v / 1e3).toFixed(2)}K`;
    return String(Math.floor(v));
}

/** URL gambar untuk emoji: kustom <:nama:id> lewat CDN Discord, Unicode lewat Twemoji. */
function emojiImageUrl(emoji) {
    const text = String(emoji || '');
    const custom = /^<(a?):\w+:(\d+)>$/.exec(text);
    if (custom) return `https://cdn.discordapp.com/emojis/${custom[2]}.png?size=96`;
    const points = [...text].map((c) => c.codePointAt(0).toString(16));
    if (!points.length) return null;
    const cleaned = points.includes('200d') ? points : points.filter((p) => p !== 'fe0f');
    return `https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/72x72/${cleaned.join('-')}.png`;
}

/** Emoji cincin ("⚪💍") -> [titik warna rank, cincin]. */
function splitRingEmoji(emoji) {
    const customs = String(emoji || '').match(/<a?:\w+:\d+>/g);
    if (customs) return { dot: customs.length > 1 ? customs[0] : null, ring: customs[customs.length - 1] };
    const parts = [...String(emoji || '')].filter((c) => c !== '\ufe0f');
    return { dot: parts[0] || null, ring: parts.length > 1 ? parts[parts.length - 1] : null };
}

/** Pecah teks jadi baris sesuai lebar (measure = fungsi ukur lebar), maksimal maxLines, sisanya "...". */
function wrapText(measure, text, maxWidth, maxLines) {
    const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const lines = [];
    let line = '';
    let i = 0;
    for (; i < words.length; i += 1) {
        const next = line ? `${line} ${words[i]}` : words[i];
        if (measure(next) <= maxWidth || !line) line = next;
        else {
            lines.push(line);
            line = words[i];
            if (lines.length === maxLines) break;
        }
    }
    if (lines.length < maxLines && line) { lines.push(line); i = words.length; }
    if (i < words.length || lines.length > maxLines) {
        const last = lines.slice(0, maxLines).pop() || '';
        let cut = last;
        while (cut.length > 1 && measure(`${cut}...`) > maxWidth) cut = cut.slice(0, -1);
        lines[Math.min(lines.length, maxLines) - 1] = `${cut.trimEnd()}...`;
    }
    return lines.slice(0, maxLines);
}

/* ---------- menggambar (API canvas 2D biasa) ---------- */

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function drawBackground(ctx, themeKey, wallpaper) {
    if (wallpaper) {
        const scale = Math.max(W / wallpaper.width, H / wallpaper.height);
        const w = wallpaper.width * scale;
        const h = wallpaper.height * scale;
        ctx.drawImage(wallpaper, (W - w) / 2, (H - h) / 2, w, h);
        ctx.fillStyle = 'rgba(8,4,28,0.35)';
        ctx.fillRect(0, 0, W, H);
        return;
    }
    const t = THEMES[themeKey] || THEMES[DEFAULT_THEME];
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, t.sky[0]);
    sky.addColorStop(0.55, t.sky[1]);
    sky.addColorStop(1, t.sky[2]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 60; i += 1) ctx.fillRect((i * 197) % W, (i * 53) % 220, 1.5, 1.5);

    const cx = W * 0.58;
    const cy = 230;
    const radius = 175;
    const sun = ctx.createLinearGradient(0, cy - radius, 0, cy + radius);
    sun.addColorStop(0, t.sun[0]);
    sun.addColorStop(0.55, t.sun[1]);
    sun.addColorStop(1, t.sun[2]);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = sun;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = 'rgba(20,5,40,0.65)';
    for (let i = 0; i < 9; i += 1) ctx.fillRect(cx - radius, cy + i * 20 - 10, radius * 2, 3 + i);
    ctx.restore();

    const mountain = [[0, H], [0, 470], [80, 430], [170, 462], [270, 400], [340, 372], [430, 420],
        [520, 452], [610, 392], [700, 430], [760, 410], [W, 450], [W, H]];
    ctx.beginPath();
    mountain.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    const rock = ctx.createLinearGradient(0, 370, 0, H);
    rock.addColorStop(0, t.rock[0]);
    rock.addColorStop(1, t.rock[1]);
    ctx.fillStyle = rock;
    ctx.fill();
    ctx.strokeStyle = t.edge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = `${t.grid}55`;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 8; i += 1) {
        ctx.beginPath();
        ctx.moveTo(0, 480 + i * 17);
        ctx.lineTo(W, 480 + i * 17);
        ctx.stroke();
    }
    ctx.fillStyle = 'rgba(8,4,28,0.22)';
    ctx.fillRect(0, 0, W, H);
}

/**
 * data: { title, level, rank, xp, needed, cash, teamName, animals:[{ image, level }], about, accent, theme,
 *         spouse: { name, ring, dot (Image|null) } | null, avatar, wallpaper }
 */
function drawProfile(ctx, data, fontOf = (size, weight = 'bold') => `${weight} ${size}px sans-serif`, fmt = (n) => String(n)) {
    ctx.save();
    roundRect(ctx, 0, 0, W, H, 28);
    ctx.clip();
    drawBackground(ctx, data.theme, data.wallpaper);

    const accent = parseAccent(data.accent) || '#ffffff';
    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 6;

    // avatar persegi
    ctx.shadowBlur = 0;
    if (data.avatar) ctx.drawImage(data.avatar, 30, 30, 200, 200);
    else { ctx.fillStyle = '#3a3347'; ctx.fillRect(30, 30, 200, 200); }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(30, 30, 200, 200);
    ctx.shadowBlur = 6;

    // title
    ctx.textAlign = 'left';
    ctx.fillStyle = accent;
    let size = 44;
    ctx.font = fontOf(size, 'normal');
    while (size > 22 && ctx.measureText(data.title).width > 515) { size -= 2; ctx.font = fontOf(size, 'normal'); }
    ctx.fillText(data.title, 255, 190);

    // panel level / rank / xp
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 250, W, 112);
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#ffffff';
    ctx.font = fontOf(22, 'normal');
    ctx.fillText('Level', 40, 340);
    const levelText = fmt(data.level);
    let lsize = 84;
    ctx.font = fontOf(lsize);
    while (lsize > 40 && ctx.measureText(levelText).width > 170) { lsize -= 4; ctx.font = fontOf(lsize); }
    ctx.fillText(levelText, 108, 342);

    ctx.font = fontOf(24);
    ctx.fillText(`Rank: ${data.rank ? `#${fmt(data.rank)}` : '-'}`, 300, 292);
    ctx.textAlign = 'right';
    ctx.fillText(`XP: ${fmt(data.xp)}/${fmt(data.needed)}`, 760, 292);
    ctx.textAlign = 'left';
    const barX = 300;
    const barY = 306;
    const barW = 460;
    const ratio = data.needed > 0 ? Math.max(0, Math.min(1, data.xp / data.needed)) : 0;
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(barX, barY, barW, 26);
    ctx.fillStyle = accent;
    ctx.fillRect(barX + 3, barY + 3, Math.max(0, (barW - 6) * ratio), 20);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(barX, barY, barW, 26);
    ctx.shadowBlur = 6;

    // panel cash + team
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.fillRect(0, 372, W, 100);
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = fontOf(40);
    ctx.fillText(data.cash, 130, 424);
    ctx.font = fontOf(22, 'normal');
    ctx.fillText('Cash', 130, 456);

    // Nama team (kosong kalau belum diberi nama) dan hewan team yang sedang dipakai (0-3 hewan, sesuai isi team).
    if (data.teamName) {
        ctx.font = fontOf(26, 'normal');
        ctx.fillText(data.teamName, 470, 400);
    }
    const animals = data.animals || [];
    if (animals.length) {
        const step = 110;
        const start = 470 - ((animals.length - 1) * step) / 2;
        animals.forEach((a, i) => {
            const cx = start + i * step;
            ctx.textAlign = 'left';
            if (a.image) ctx.drawImage(a.image, cx - 46, 410, 40, 40);
            ctx.fillStyle = '#ffffff';
            ctx.font = fontOf(26);
            ctx.fillText(String(a.level), cx + 2, 440);
        });
    }

    // about me
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = fontOf(32, 'normal');
    ctx.fillText('About me', 40, 520);
    ctx.font = fontOf(22, 'normal');
    wrapText((t) => ctx.measureText(t).width, data.about, 470, 2).forEach((line, i) => ctx.fillText(line, 40, 552 + i * 28));

    // cincin + pasangan di kanan
    if (data.spouse) {
        if (data.spouse.ring) ctx.drawImage(data.spouse.ring, 706, 484, 54, 54);
        if (data.spouse.dot) ctx.drawImage(data.spouse.dot, 696, 518, 26, 26);
        ctx.textAlign = 'right';
        ctx.font = fontOf(16, 'normal');
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillText('Married to', 692, 508);
        ctx.font = fontOf(26);
        ctx.fillStyle = '#ffffff';
        let nsize = 26;
        while (nsize > 14 && ctx.measureText(data.spouse.name).width > 240) { nsize -= 2; ctx.font = fontOf(nsize); }
        ctx.fillText(data.spouse.name, 692, 538);
    }
    ctx.restore();
}

/* ---------- render PNG (hanya di bot) ---------- */

const imageCache = new Map();
async function loadEmojiImage(emoji) {
    const url = emojiImageUrl(emoji);
    if (!url) return null;
    if (!imageCache.has(url)) {
        const { loadImage } = require('@napi-rs/canvas');
        const axios = require('axios');
        imageCache.set(url, axios.get(url, { responseType: 'arraybuffer', timeout: 2500 })
            .then((res) => loadImage(Buffer.from(res.data)))
            .catch(() => { imageCache.delete(url); return null; }));
        if (imageCache.size > 200) imageCache.delete(imageCache.keys().next().value);
    }
    return imageCache.get(url);
}

async function renderProfile(data) {
    const { createCanvas, loadImage } = require('@napi-rs/canvas');
    const { shared } = require('./levelUpCard');
    const { fmt } = require('./utils');
    shared.ensureFont();
    const wallpaper = data.wallpaperBuffer ? await loadImage(data.wallpaperBuffer).catch(() => null) : null;
    const canvas = createCanvas(W * SCALE, H * SCALE);
    const ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);
    drawProfile(ctx, { ...data, wallpaper }, shared.font, fmt);
    // encode() jalan di thread lain, jadi bot tidak tersendat saat membuat PNG
    return typeof canvas.encode === 'function' ? canvas.encode('png') : canvas.toBuffer('image/png');
}

module.exports = {
    W, H, THEMES, DEFAULT_THEME, LIMITS,
    renderable, cardName, parseAccent, shortNum, emojiImageUrl, splitRingEmoji, wrapText,
    drawProfile, loadEmojiImage, renderProfile
};
