// handlers/boostHandler.js
const BoostSettings = require('../models/boost/BoostSettings');
const BoosterRole = require('../models/boost/BoosterRole');
const { EmbedBuilder } = require('discord.js');

/**
 * Replace placeholders in text with actual values
 */
function replacePlaceholders(text, data) {
    if (!text) return '';
    return text
        .replace(/\{user\}/g, data.mention)
        .replace(/\{username\}/g, data.username)
        .replace(/\{servername\}/g, data.servername)
        .replace(/\{server\}/g, data.servername)
        .replace(/\{boostlevel\}/g, data.boostlevel)
        .replace(/\{boostcount\}/g, data.boostcount);
}

/**
 * Handle boost notifications (embed biasa)
 */
async function handleBoostNotification(oldMember, newMember, isBoost) {
    try {
        const guild = newMember.guild;
        const boostSettings = await BoostSettings.findOne({ serverId: guild.id });

        if (!boostSettings?.boostStatus || !boostSettings.boostChannelId) return;

        const boostChannel = guild.channels.cache.get(boostSettings.boostChannelId);
        if (!boostChannel) return;

        const user = newMember.user;
        const boostLevel = guild.premiumTier;
        const boostCount = guild.premiumSubscriptionCount || 0;

        // Data for placeholders
        const placeholderData = {
            mention: `<@${user.id}>`,
            username: user.username,
            servername: guild.name,
            boostlevel: boostLevel,
            boostcount: boostCount
        };

        const template = isBoost ? boostSettings.boostMessage : boostSettings.removeMessage;
        const fallback = isBoost
            ? `Thank you ${user.username} for boosting our server!`
            : `${user.username} is no longer boosting our server.`;
        const message = replacePlaceholders(template, placeholderData) || fallback;

        const embed = new EmbedBuilder()
            .setColor(isBoost ? 0xf47fff : 0xff0000)
            .setTitle((replacePlaceholders(isBoost ? boostSettings.boostTitle : boostSettings.removeTitle, placeholderData)
                || (isBoost ? '🚀 Server Boosted!' : '😢 Boost Removed')).slice(0, 256))
            .setDescription(message.slice(0, 4000))
            .setThumbnail(user.displayAvatarURL({ extension: 'png', size: 256 }))
            .addFields(
                { name: 'Server Level', value: `Level ${boostLevel}`, inline: true },
                { name: 'Total Boosts', value: `${boostCount}`, inline: true }
            )
            .setTimestamp();

        await boostChannel.send({ embeds: [embed], allowedMentions: { parse: [] } });

    } catch (error) {
        console.error('❌ Error in boost notification handler:', error);
    }
}

/**
 * Hapus custom role booster (kalau ada) saat boost dicabut atau orangnya keluar server.
 */
async function removeBoosterRole(guild, userId) {
    try {
        const saved = await BoosterRole.findOneAndDelete({ guildId: guild.id, userId });
        if (!saved) return;
        const role = guild.roles.cache.get(saved.roleId) || await guild.roles.fetch(saved.roleId).catch(() => null);
        if (role) await role.delete('Boost removed, custom booster role deleted');
    } catch (error) {
        console.error('❌ Error removing booster role:', error);
    }
}

/**
 * Main boost handler - unchanged functionality
 */
module.exports = function boostHandler(client) {
    client.on('guildMemberUpdate', async (oldMember, newMember) => {
        try {
            // Check if boost status changed - same logic as before
            const oldBoost = oldMember.premiumSince;
            const newBoost = newMember.premiumSince;

            if (!oldBoost && newBoost) {
                // User started boosting
                await handleBoostNotification(oldMember, newMember, true);
            } else if (oldBoost && !newBoost) {
                // User stopped boosting: custom role dihapus walau notifikasi boost dimatikan
                await removeBoosterRole(newMember.guild, newMember.id);
                await handleBoostNotification(oldMember, newMember, false);
            }

        } catch (error) {
            console.error('❌ Error in boost handler:', error);
        }
    });

    // Keluar dari server berarti boost juga hilang
    client.on('guildMemberRemove', (member) => {
        removeBoosterRole(member.guild, member.id).catch(() => {});
    });
};
