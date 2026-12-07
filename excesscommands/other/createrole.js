const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const BoosterRole = require('../../models/boost/BoosterRole');
const adminOrBotOwner = require('../../utils/adminOrBotOwner');

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ICON_LIMIT = 256 * 1024; // batas ukuran ikon role dari Discord
const DEFAULT_COLOR = 0x99aab5;
// The custom role is placed right above this role (if it exists in the server)
const ANCHOR_ROLE_ID = '1560812001637171220';

const reply = (message, payload) => message.reply({
    ...(typeof payload === 'string' ? { content: payload } : payload),
    allowedMentions: { parse: [], repliedUser: false }
});

/** "@user | nama role | #warna" -> { targetId, name, color }. Bagian @user boleh dilewati (berarti diri sendiri). */
function parseArgs(text) {
    const parts = String(text || '').split('|').map((p) => p.trim());
    let targetId = null;
    const mention = /^<@!?(\d{17,20})>$|^(\d{17,20})$/.exec(parts[0] || '');
    if (mention) {
        targetId = mention[1] || mention[2];
        parts.shift();
    }
    const name = (parts[0] || '').trim();
    const colorText = (parts[1] || '').trim();
    // Satu warna = warna biasa, dua warna = gradient. Contoh: "#292929" atau "#292929 #ff0000".
    let color = null;
    let color2 = null;
    let badColor = false;
    if (colorText) {
        const found = colorText.match(/#[0-9a-f]{6}(?![0-9a-f])/gi)
            || (/^[0-9a-f]{6}$/i.test(colorText) ? [colorText] : []);
        const leftover = colorText.replace(/#?[0-9a-f]{6}/gi, '').replace(/[\s,]/g, '');
        if (!found.length || found.length > 2 || leftover) badColor = true;
        else {
            color = parseInt(found[0].replace('#', ''), 16);
            if (found[1]) color2 = parseInt(found[1].replace('#', ''), 16);
        }
    }
    return { targetId, name, color, color2, badColor };
}

/** Kecilkan gambar jadi 128x128 PNG supaya muat di batas ikon role. */
async function prepareIcon(buffer) {
    try {
        const { createCanvas, loadImage } = require('@napi-rs/canvas');
        const img = await loadImage(buffer);
        const size = 128;
        const canvas = createCanvas(size, size);
        const ctx = canvas.getContext('2d');
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        return await canvas.encode('png');
    } catch {
        return buffer.length <= ICON_LIMIT ? buffer : null;
    }
}

async function downloadImage(attachment) {
    if (!attachment.contentType?.startsWith('image/') || attachment.size > MAX_IMAGE_BYTES) return null;
    const res = await fetch(attachment.url);
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
}

module.exports = {
    name: 'createrole',
    description: 'Create a custom role for a booster (attach an image as the icon).',
    parseArgs,
    async execute(message, args) {
        const guild = message.guild;
        const typed = message.content.toLowerCase();
        const prefix = message.content.slice(0, Math.max(0, typed.indexOf('createrole')));
        const usage = `Format: \`${prefix}createrole @user | role name | #color\` or \`#color1 #color2\` (gradient)\nAttach an image to use it as the role icon (optional). Leave out @user to use it for yourself.`;

        const { targetId, name, color, color2, badColor } = parseArgs(args.join(' '));
        if (!name) return reply(message, `❌ Please give the role a name.\n${usage}`);
        if (name.length > 100) return reply(message, '❌ The role name can be 100 characters at most.');
        if (badColor) return reply(message, `❌ Invalid color. Use a hex code like \`#292929\` (two codes make a gradient: \`#292929 #ff0000\`).\n${usage}`);

        const target = targetId
            ? (message.mentions.members?.get(targetId) || await guild.members.fetch(targetId).catch(() => null))
            : message.member;
        if (!target) return reply(message, '❌ Member not found.');

        const isStaff = adminOrBotOwner(message) || message.member.permissions.has(PermissionFlagsBits.ManageRoles);
        if (target.id !== message.author.id && !isStaff) {
            return reply(message, '❌ You can only create a custom role for yourself.');
        }
        if (!target.premiumSince) {
            return reply(message, `❌ ${target.id === message.author.id ? 'You are' : 'That member is'} not boosting this server. Custom roles are for boosters only.`);
        }
        if (!guild.members.me?.permissions.has(PermissionFlagsBits.ManageRoles)) {
            return reply(message, '❌ I need the **Manage Roles** permission.');
        }

        // Ikon role (opsional): butuh server yang mendukung ikon role (boost level 2)
        const attachment = message.attachments.first();
        let icon = null;
        let iconNote = null;
        if (attachment) {
            if (!guild.features.includes('ROLE_ICONS')) {
                iconNote = 'This server cannot use role icons yet (needs boost level 2), so the image was not applied.';
            } else {
                const raw = await downloadImage(attachment).catch(() => null);
                icon = raw ? await prepareIcon(raw) : null;
                if (!icon) iconNote = 'The file cannot be used as an icon (it must be an image, 8 MB at most).';
            }
        }

        const saved = await BoosterRole.findOne({ guildId: guild.id, userId: target.id });
        let role = saved ? (guild.roles.cache.get(saved.roleId) || await guild.roles.fetch(saved.roleId).catch(() => null)) : null;
        const reason = `Custom booster role for ${target.user.tag}`;
        const finalColor = color ?? role?.color ?? DEFAULT_COLOR;
        let updated = false;

        // Gradient needs the ENHANCED_ROLE_COLORS server feature; without it, use the first color only
        let gradient = color2 !== null;
        if (gradient && !guild.features.includes('ENHANCED_ROLE_COLORS')) {
            gradient = false;
            iconNote = [iconNote, 'This server cannot use gradient colors yet, so only the first color was used.'].filter(Boolean).join('\n');
        }
        // Tanpa warna baru, role lama dibiarkan seperti semula
        const colors = (color !== null || !role)
            ? { primaryColor: finalColor, ...(gradient ? { secondaryColor: color2 } : {}) }
            : null;

        try {
            if (role) {
                role = await role.edit({ name, ...(colors ? { colors } : {}), ...(icon ? { icon } : {}), reason });
                updated = true;
            } else {
                role = await guild.roles.create({ name, colors, ...(icon ? { icon } : {}), mentionable: false, reason });
                await BoosterRole.findOneAndUpdate(
                    { guildId: guild.id, userId: target.id },
                    { roleId: role.id },
                    { upsert: true, new: true, setDefaultsOnInsert: true }
                );
            }
            if (!target.roles.cache.has(role.id)) await target.roles.add(role, reason);
        } catch (error) {
            console.error('createrole failed:', error);
            return reply(message, `❌ Failed to create the role: ${error.message}`);
        }

        // Taruh tepat di atas role booster
        const anchor = guild.roles.cache.get(ANCHOR_ROLE_ID) || await guild.roles.fetch(ANCHOR_ROLE_ID).catch(() => null);
        if (anchor && role.position !== anchor.position + 1) {
            try {
                await role.setPosition(anchor.position + 1, { reason });
            } catch (error) {
                console.error('createrole setPosition failed:', error.message);
                iconNote = [iconNote, 'Could not move the role. Make sure my role is above the booster role.'].filter(Boolean).join('\n');
            }
        }

        const embed = new EmbedBuilder()
            .setColor(finalColor)
            .setTitle(updated ? '✅ Custom Role Updated!' : '✅ Custom Role Created!')
            .setDescription([
                `**Member**\n<@${target.id}>`,
                `**Role**\n<@&${role.id}>`,
                `**Color**\n${[finalColor, ...(colors?.secondaryColor !== undefined ? [colors.secondaryColor] : [])].map((c) => `\`#${c.toString(16).padStart(6, '0').toUpperCase()}\``).join(' → ')}`,
                ...(iconNote ? [`⚠️ ${iconNote}`] : [])
            ].join('\n\n'))
            .setFooter({ text: 'Custom Booster Role' })
            .setTimestamp();
        if (icon && attachment) embed.setThumbnail(attachment.url);

        return reply(message, { embeds: [embed] });
    }
};
