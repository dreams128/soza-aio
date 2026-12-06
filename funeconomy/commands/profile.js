// Based on OwO Bot by Christopher Thai, CC BY-NC-SA 4.0 (https://github.com/ChristopherBThai/Discord-OwO-Bot)
const { AttachmentBuilder } = require('discord.js');
const cfg = require('../config');
const Level = require('../../models/funeconomy/level');
const ProfileCard = require('../../models/funeconomy/profileCard');
const FunTeam = require('../../models/funeconomy/team');
const Animal = require('../../models/funeconomy/animal');
const Economy = require('../../models/funeconomy/economy');
const { CATEGORIES } = require('../../models/funeconomy/ranking');
const { progress } = require('../leveling');
const animalUtil = require('../battle/animalUtil');
const { ANIMALS } = require('../zoo/data');
const marriageDb = require('../shop/marriageDb');
const ringShop = require('../shop/ringShop');
const card = require('../profileCard');
const emojis = require('../customEmoji');
const cardImage = require('../../utils/cardImage');
const { displayName, send, errorLine } = require('../utils');

const OPTIONS = 'about, title, accent, background, wallpaper, public, private';
const themeNames = () => Object.keys(card.THEMES).join(', ');
const ok = (message, text) => send(message, `🪪 | **${displayName(message)}**, ${text}`);
const fail = (message, text) => send(message, errorLine(displayName(message), text));

// sprofile set <about|title|accent|background|wallpaper|public|private> {argument}
async function setOption(message, args, client) {
    const userId = message.author.id;
    const option = args[0]?.toLowerCase();
    const rest = args.slice(1);
    const text = rest.join(' ').trim();

    switch (option) {
    case 'about': {
        if (!text) return fail(message, 'please write something! Example: `' + `${cfg.PREFIX}profile set about Hello!` + '`');
        const clean = card.renderable(text);
        if (!clean) return fail(message, 'that text has no characters I can show on the card!');
        if (clean.length > card.LIMITS.about) return fail(message, `your about me is too long! The limit is **${card.LIMITS.about}** characters.`);
        await ProfileCard.setFields(userId, { about: clean });
        return showProfile(message, message.author, client);
    }
    case 'title': {
        if (!text) return fail(message, 'please write a title! Example: `' + `${cfg.PREFIX}profile set title soza` + '`');
        const clean = card.renderable(text);
        if (!clean) return fail(message, 'that title has no characters I can show on the card!');
        if (clean.length > card.LIMITS.title) return fail(message, `your title is too long! The limit is **${card.LIMITS.title}** characters.`);
        await ProfileCard.setFields(userId, { title: clean });
        return showProfile(message, message.author, client);
    }
    case 'accent': {
        if (['default', 'reset', 'none'].includes(text.toLowerCase())) {
            await ProfileCard.setFields(userId, { accent: '' });
            return showProfile(message, message.author, client);
        }
        const accent = card.parseAccent(text);
        if (!accent) return fail(message, 'invalid color! Use a hex color like `' + `${cfg.PREFIX}profile set accent #FFFFFF` + '`.');
        await ProfileCard.setFields(userId, { accent });
        return showProfile(message, message.author, client);
    }
    case 'background': {
        const choice = text.toLowerCase();
        if (!choice) return fail(message, `please choose a background: ${themeNames()}, or \`default\`.`);
        const theme = choice === 'default' ? '' : choice;
        if (theme && !card.THEMES[theme]) return fail(message, `I don't know that background! Choose: ${themeNames()}, or \`default\`.`);
        await ProfileCard.setFields(userId, { background: theme, wallpaper: null });
        return showProfile(message, message.author, client);
    }
    case 'wallpaper': {
        if (['default', 'reset', 'none'].includes(rest[0]?.toLowerCase())) {
            await ProfileCard.setFields(userId, { wallpaper: null });
            return showProfile(message, message.author, client);
        }
        const found = await cardImage.findImage(message, rest[0]);
        if (!found) return fail(message, 'send an image together with this command (or reply to a message with an image). Use `default` to remove it.');
        if (found.type && !found.type.startsWith('image/')) return fail(message, 'that file is not an image!');
        if (found.size > cardImage.MAX_IMAGE_BYTES) return fail(message, 'that image is too big! Please use one under 8 MB.');
        try {
            const { prepareBackground } = require('../../utils/musicProfileCard');
            const image = await prepareBackground(await cardImage.download(found.url));
            await ProfileCard.setFields(userId, { wallpaper: image });
            return showProfile(message, message.author, client);
        } catch (error) {
            console.error('[FUNECONOMY] Profile wallpaper failed:', error.message);
            return fail(message, 'I could not use that image. Please try another one.');
        }
    }
    case 'public':
    case 'private':
        await ProfileCard.setFields(userId, { isPublic: option === 'public' });
        // Seperti OwO: private/public membalas teks singkat (bukan kartu)
        return send(message, `${emojis.get('gear')} | **${displayName(message)}**, Your profile can ${option === 'public' ? 'now' : '**not**'} be seen by anyone!`);
    default:
        return fail(message, `please choose what to change: ${OPTIONS}.`);
    }
}

async function targetOf(message, args, client) {
    let target = message.mentions.users.first() || null;
    const idArg = args.find((arg) => /^\d{17,20}$/.test(arg));
    if (!target && idArg) target = await client.users.fetch(idArg).catch(() => null);
    return target;
}

async function spouseOf(userId, message, client) {
    const marriage = await marriageDb.getMarriage(userId).catch(() => null);
    if (!marriage) return null;
    const partnerId = marriageDb.partnerOf(marriage, userId);
    const member = message.guild.members.cache.get(partnerId);
    const user = member?.user || await client.users.fetch(partnerId).catch(() => null);
    const ring = ringShop.getRing(marriage.ring);
    const parts = card.splitRingEmoji(ring?.emoji);
    const [ringImg, dotImg] = await Promise.all([card.loadEmojiImage(parts.ring), card.loadEmojiImage(parts.dot)]);
    return { name: card.cardName(member?.displayName ?? user?.globalName, user?.username), ring: ringImg, dot: dotImg };
}

async function teamOf(userId) {
    const doc = await FunTeam.findOne({ userId }).lean();
    const team = doc?.teams?.[doc.active || 0] || doc?.teams?.[0];
    if (!team) return { teamName: null, animals: [] };
    const names = (team.slots || []).filter(Boolean);
    const docs = names.length ? await Animal.find({ userId, name: { $in: names } }).lean() : [];
    const byName = Object.fromEntries(docs.map((d) => [d.name, d]));
    const animals = await Promise.all((team.slots || []).map(async (key) => {
        if (!key || !ANIMALS[key] || !byName[key]) return null;
        return { image: await card.loadEmojiImage(ANIMALS[key].uni), level: animalUtil.toLvl(byName[key].xp || 0).lvl };
    }));
    return { teamName: card.renderable(team.name) || null, animals: animals.filter(Boolean) };
}

// Buat dan kirim kartu profil. Dipakai oleh `sprofile` dan langsung setelah `sprofile set ...` (seperti OwO).
async function showProfile(message, target, client) {
    message.channel.sendTyping?.().catch(() => {});
    const { shared } = require('../levelUpCard');
    // Semua pengambilan data jalan bersamaan (tidak berurutan) supaya kartu cepat jadi
    const [profile, prefs, ranking, cash, team, spouse, avatar] = await Promise.all([
        Level.getProfile(target.id),
        ProfileCard.getWithWallpaper(target.id),
        CATEGORIES.level.rankOf(target.id, { scope: 'global' }).catch(() => null),
        Economy.getCash(target.id).catch(() => 0),
        teamOf(target.id).catch(() => ({ teamName: null, animals: [] })),
        spouseOf(target.id, message, client).catch(() => null),
        shared.loadAvatar(target.displayAvatarURL?.({ extension: 'png', size: 256 }) ?? null)
    ]);
    const member = message.guild.members.cache.get(target.id);
    if (!profile) {
        return fail(message, `**${card.cardName(member?.displayName, target.username)}** hasn't registered yet! They need to use any economy command first.`);
    }
    if (target.id !== message.author.id && prefs && prefs.isPublic === false) {
        return fail(message, 'this profile is private!');
    }
    const { level, into, needed } = progress(profile.xp);

    try {
        const png = await card.renderProfile({
            title: prefs?.title || card.renderable(target.username) || 'Unknown',
            level, rank: ranking?.rank ?? null, xp: into, needed,
            cash: card.shortNum(cash),
            teamName: team.teamName, animals: team.animals,
            about: prefs?.about || '',
            accent: prefs?.accent, theme: prefs?.background,
            wallpaperBuffer: prefs?.wallpaper || null,
            spouse, avatar
        });
        return message.channel.send({
            files: [new AttachmentBuilder(png, { name: 'profile.png' })],
            allowedMentions: { parse: [] }
        });
    } catch (error) {
        console.error('[FUNECONOMY] Profile card failed:', error.message);
        return fail(message, 'I could not make your profile card. Please try again later.');
    }
}

module.exports = {
    name: 'profile',
    aliases: [],
    async execute(message, args, client) {
        const sub = args[0]?.toLowerCase();
        if (sub === 'set') return setOption(message, args.slice(1), client);
        if (sub === 'edit') {
            return ok(message, `use \`${cfg.PREFIX}profile set <option> {argument}\` where option is: ${OPTIONS}. See \`${cfg.PREFIX}help profile\`.`);
        }

        const target = (await targetOf(message, args, client)) || (args.length ? null : message.author);
        if (!target) return fail(message, `wrong arguments! Usage: \`${cfg.PREFIX}profile [@user]\``);
        if (target.bot) return fail(message, "bots don't have a profile!");

        return showProfile(message, target, client);
    }
};
