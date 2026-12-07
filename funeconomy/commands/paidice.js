const { startCommand } = require('../race');

// spice <biaya masuk> [pemenang 1-3], mis. "spice 1m 3" atau "spice3 all". Thin Ice berbayar: tiap pemain (termasuk host)
// membayar biaya masuk, dan semua bayaran masuk ke hadiah.
module.exports = {
    name: 'pice',
    aliases: ['paidice', 'icebet'],
    numberSuffix: true,
    async execute(message, args, client) {
        return startCommand(message, args, client, 'paidice');
    }
};
