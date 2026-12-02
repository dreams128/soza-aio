const { startCommand } = require('../mines');

module.exports = {
    name: 'mines',
    aliases: ['mine'],
    async execute(message, args, client) {
        return startCommand(message, args, client);
    }
};
