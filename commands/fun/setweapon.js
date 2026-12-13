const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const weaponDb = require('../../funeconomy/battle/weaponDb');
const weaponView = require('../../funeconomy/battle/weaponView');
const WeaponInterface = require('../../funeconomy/battle/WeaponInterface');

// Daftar pasif (id, nama) untuk autocomplete; dibuat sekali.
let passiveCache = null;
function passiveList() {
    if (passiveCache) return passiveCache;
    passiveCache = [];
    for (const [id, P] of Object.entries(WeaponInterface.allPassives)) {
        try {
            const p = new P(null, true);
            if (!p.disabled) passiveCache.push({ id: Number(id), name: String(p.name) });
        } catch { /* lewati pasif yang tidak bisa dibuat */ }
    }
    passiveCache.sort((a, b) => a.name.localeCompare(b.name));
    return passiveCache;
}

const qualityOption = (o, text, required = false) => o
    .setName('quality').setDescription(text).setMinValue(0).setMaxValue(100).setRequired(required);

module.exports = {
    category: 'fun',
    registerGuildOnly: true,
    data: new SlashCommandBuilder()
        .setName('setweapon')
        .setDescription('Choose the passive or stats of any weapon, free, no gacha (bot creator only)')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addSubcommand((sub) => sub
            .setName('passive')
            .setDescription('Replace a passive of a weapon')
            .addStringOption((o) => o.setName('weapon').setDescription('Weapon ID, for example GGMZXH').setRequired(true))
            .addStringOption((o) => o.setName('passive').setDescription('The passive to use').setRequired(true).setAutocomplete(true))
            .addIntegerOption((o) => o.setName('slot').setDescription('Which passive slot to replace (default 1)').setMinValue(1).setMaxValue(2))
            .addIntegerOption((o) => qualityOption(o, 'Quality of the passive stats, 0-100 (default 100)')))
        .addSubcommand((sub) => sub
            .setName('stat')
            .setDescription('Set the quality of the weapon stats (all stats and passives if no stat number is given)')
            .addStringOption((o) => o.setName('weapon').setDescription('Weapon ID, for example GGMZXH').setRequired(true))
            .addIntegerOption((o) => qualityOption(o, 'Quality to set, 0-100 (100 is the best)', true))
            .addIntegerOption((o) => o.setName('stat').setDescription('Stat number to change (empty = all stats AND all passives)').setMinValue(1).setMaxValue(10))),

    async autocomplete(interaction) {
        const focused = String(interaction.options.getFocused() || '').toLowerCase();
        const choices = passiveList()
            .filter((p) => !focused || p.name.toLowerCase().includes(focused))
            .slice(0, 25)
            .map((p) => ({ name: p.name, value: String(p.id) }));
        return interaction.respond(choices);
    },

    async execute(interaction) {
        const ownerId = process.env.DISCORD_USER_ID;
        if (!ownerId || !/^\d{17,20}$/.test(ownerId)) {
            return interaction.reply({ content: 'This command is disabled. Set DISCORD_USER_ID to the bot creator’s Discord user ID.', flags: MessageFlags.Ephemeral });
        }
        if (interaction.user.id !== ownerId) {
            return interaction.reply({ content: 'Only the configured bot creator can use this command.', flags: MessageFlags.Ephemeral });
        }

        const sub = interaction.options.getSubcommand();
        const uwid = weaponDb.expandUWID(interaction.options.getString('weapon'));
        if (!uwid) return interaction.reply({ content: 'That is not a valid weapon ID!', flags: MessageFlags.Ephemeral });
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        try {
            const result = sub === 'passive'
                ? await weaponDb.ownerEdit(uwid, {
                    passiveId: Number(interaction.options.getString('passive')),
                    slot: interaction.options.getInteger('slot') ?? 1,
                    quality: interaction.options.getInteger('quality') ?? 100
                })
                : await weaponDb.ownerEdit(uwid, {
                    statIndex: interaction.options.getInteger('stat') ?? undefined,
                    quality: interaction.options.getInteger('quality')
                });

            if (result.error === 'missing') return interaction.editReply({ content: 'I could not find that weapon!' });
            if (result.error === 'passive') return interaction.editReply({ content: 'That passive does not exist!' });
            if (result.error === 'slot') return interaction.editReply({ content: `This weapon only has ${result.max} passive slot(s)!` });
            if (result.error === 'stat') return interaction.editReply({ content: `This weapon only has ${result.max} stats!` });
            if (!result.weapon) return interaction.editReply({ content: 'The weapon could not be rebuilt.' });

            const owner = await interaction.client.users.fetch(result.doc.userId).catch(() => null);
            const embed = weaponView.detailEmbed(result.weapon, owner?.username || result.doc.userId, result.doc.animal);
            return interaction.editReply({ content: `Updated weapon \`${result.weapon.uwid}\` of **${owner?.username || result.doc.userId}**.`, embeds: [embed] });
        } catch (error) {
            console.error('[FUNECONOMY] /setweapon failed:', error);
            return interaction.editReply({ content: 'The weapon could not be changed. Please try again later.' });
        }
    }
};
