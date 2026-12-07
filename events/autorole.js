const Autorole = require('../models/autorole/autorole'); 

module.exports = (client) => {
    client.on('guildMemberAdd', async member => {
        try {
            const guildId = member.guild.id;
            const settings = await Autorole.findOne({ serverId: guildId });

            if (!settings || settings.status !== true) {
                return;
            }

            const botHighest = member.guild.members.me.roles.highest.position;
            const roles = [];

            for (const roleId of settings.allRoleIds()) {
                const role = member.guild.roles.cache.get(roleId);

                if (!role) {
                    console.error(`Autorole: Role with ID ${roleId} not found in guild ${member.guild.name} (${guildId})`);
                    continue;
                }

                if (role.position >= botHighest) {
                    console.error(`Autorole: Cannot assign role ${role.name} in guild ${member.guild.name} - role hierarchy issue`);
                    continue;
                }

                if (!role.editable) {
                    console.error(`Autorole: Role ${role.name} in guild ${member.guild.name} is not editable by the bot`);
                    continue;
                }

                roles.push(role);
            }

            if (!roles.length) return;

            // All roles at once; roles that cannot be given are skipped above, the rest are still assigned
            await member.roles.add(roles, 'Auto-role assignment');

        } catch (error) {
            //console.error(`Autorole: Failed to assign role to user ${member.user.tag} in guild ${member.guild.name}:`, error);
        }
    });
};