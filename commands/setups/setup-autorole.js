const { SlashCommandBuilder, PermissionsBitField, EmbedBuilder } = require('discord.js');
const Autorole = require('../../models/autorole/autorole'); // Import the schema
const cmdIcons = require('../../UI/icons/commandicons');
const checkPermissions = require('../../utils/checkPermissions');

const roleList = (guild, ids) => ids.length
    ? ids.map((id) => (guild.roles.cache.get(id) ? `${guild.roles.cache.get(id)}` : `\`${id}\` (Role not found)`)).join('\n')
    : 'No roles';

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-autorole')
        .setDescription('Set or view the auto-roles for a server')
        .setDefaultMemberPermissions(PermissionsBitField.Flags.ManageChannels)
        // Subcommand for adding a role to the auto-role list
        .addSubcommand(sub =>
            sub
                .setName('set')
                .setDescription('Add a role to the auto-role list (new members get all of them)')
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('The role to be assigned to new members')
                        .setRequired(true))
                .addBooleanOption(option =>
                    option.setName('status')
                        .setDescription('Enable or disable the auto-role')
                        .setRequired(true))
        )
        // Subcommand for removing a role from the list
        .addSubcommand(sub =>
            sub
                .setName('remove')
                .setDescription('Remove a role from the auto-role list')
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('The role to remove from the list')
                        .setRequired(true))
        )
        // Subcommand for viewing the auto-role configuration
        .addSubcommand(sub =>
            sub
                .setName('view')
                .setDescription('View the auto-role configuration for the server')
        ),

    async execute(interaction) {
        if (interaction.isCommand && interaction.isCommand()) {
            const subcommand = interaction.options.getSubcommand();
            const guild = interaction.guild;
            const serverId = guild.id;
            
            if (!await checkPermissions(interaction)) return;

            if (subcommand === 'set' || subcommand === 'remove') {
                // Check if the user has permission to manage channels
                if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageChannels)) {
                    const embed = new EmbedBuilder()
                        .setColor('#ff0000')
                        .setDescription('You do not have permission to use this command.');
                    return interaction.reply({ embeds: [embed], flags: 64 });
                }

                const role = interaction.options.getRole('role');

                // Retrieve the server owner ID
                const serverOwnerId = guild.ownerId;
                const memberId = interaction.user.id;
                
                try {
                    const storedConfig = await Autorole.findOne({ serverId });
                    const designatedOwnerId = storedConfig?.ownerId;

                    // Only allow the server owner or designated owner to configure
                    if (memberId !== serverOwnerId && memberId !== designatedOwnerId) {
                        return interaction.reply({
                            content: 'Only the server owner or specified owners can use this command.',
                            flags: 64
                        });
                    }

                    const current = storedConfig ? storedConfig.allRoleIds() : [];

                    if (subcommand === 'remove') {
                        if (!current.includes(role.id)) {
                            return interaction.reply({ content: `${role} is not in the auto-role list.`, flags: 64, allowedMentions: { parse: [] } });
                        }
                        const left = current.filter((id) => id !== role.id);
                        await Autorole.findOneAndUpdate(
                            { serverId },
                            { $set: { roleIds: left }, $unset: { roleId: 1 } },
                            { new: true }
                        );
                        const embed = new EmbedBuilder()
                            .setColor('#ff0000')
                            .setTitle('Auto-Role Removed')
                            .setDescription(`${role} was removed from the auto-role list.`)
                            .addFields({ name: 'Roles now', value: roleList(guild, left) })
                            .setTimestamp();
                        return interaction.reply({ embeds: [embed], flags: 64, allowedMentions: { parse: [] } });
                    }

                    const status = interaction.options.getBoolean('status');

                    // Check if the role is valid and can be assigned by the bot
                    if (role.position >= guild.members.me.roles.highest.position) {
                        return interaction.reply({
                            content: 'I cannot assign this role as it is higher than or equal to my highest role.',
                            flags: 64
                        });
                    }

                    // Add the role to the list (the old single role is kept and migrated into the list)
                    const roleIds = [...new Set([...current, role.id])];
                    await Autorole.findOneAndUpdate(
                        { serverId },
                        {
                            $set: { serverId, roleIds, status, ownerId: serverOwnerId },
                            $unset: { roleId: 1 }
                        },
                        { upsert: true, new: true }
                    );

                    const embed = new EmbedBuilder()
                        .setColor('#00ff00')
                        .setTitle('Auto-Role Updated')
                        .setDescription(`Auto-role has been ${status ? 'enabled' : 'disabled'}. Added ${role} to the list.`)
                        .addFields(
                            { name: 'Roles', value: roleList(guild, roleIds), inline: true },
                            { name: 'Status', value: status ? 'Enabled' : 'Disabled', inline: true }
                        )
                        .setTimestamp();

                    return interaction.reply({ embeds: [embed], flags: 64, allowedMentions: { parse: [] } });

                } catch (error) {
                    console.error('Error updating autorole configuration:', error);
                    return interaction.reply({
                        content: 'An error occurred while updating the auto-role configuration.',
                        flags: 64
                    });
                }

            } else if (subcommand === 'view') {
                try {
                    // View the current auto-role configuration
                    const configData = await Autorole.findOne({ serverId });
                    
                    let embed;
                    if (configData) {
                        embed = new EmbedBuilder()
                            .setColor('#3498db')
                            .setTitle('Auto-Role Configuration')
                            .addFields(
                                { name: 'Status', value: configData.status ? '✅ Enabled' : '❌ Disabled', inline: true },
                                { name: 'Roles', value: roleList(guild, configData.allRoleIds()), inline: true },
                                { name: 'Owner', value: `<@${configData.ownerId}>`, inline: true }
                            )
                            .setTimestamp();
                    } else {
                        embed = new EmbedBuilder()
                            .setColor('#ff9900')
                            .setTitle('Auto-Role Configuration')
                            .setDescription('No auto-role configuration found for this server.\nPlease set it up using `/setup-autorole set`.')
                            .setTimestamp();
                    }

                    return interaction.reply({ embeds: [embed], flags: 64, allowedMentions: { parse: [] } });

                } catch (error) {
                    console.error('Error fetching autorole configuration:', error);
                    return interaction.reply({
                        content: 'An error occurred while fetching the auto-role configuration.',
                        flags: 64
                    });
                }
            }
        } else {
            // If not used as a slash command, alert the user
            const embed = new EmbedBuilder()
                .setColor('#3498db')
                .setAuthor({ 
                    name: "Alert!", 
                    iconURL: cmdIcons.dotIcon,
                    url: "https://discord.gg/xQF9f9yUEM"
                })
                .setDescription('- This command can only be used through slash commands!\n- Please use `/setup-autorole`')
                .setTimestamp();
    
            await interaction.reply({ embeds: [embed] });
        }
    }
};