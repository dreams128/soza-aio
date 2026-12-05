const cfg = require('../config');

// Teks bantuan per command, dibuat seperti OwO. Hanya `shelp profile` yang membalas.
const HELP = {
    profile: (p) => [
        '```md\n' + `< ${p}profile edit | set [about|background|wallpaper|title|accent|public|private] {argument} >` + '\n```',
        '```md\n# Description\nDisplay your profile! Level up by talking on Discord!\n# Example Command(s)\n'
            + `${p}profile , ${p}profile edit , ${p}profile set about Hello! , ${p}profile set private , ${p}profile set accent #FFFFFF` + '\n```',
        '```md\n> Remove brackets when typing commands\n> [] = optional arguments\n> {} = optional user input\n```'
    ].join('\n')
};

// "shelp" saja tidak membalas apa-apa (dianggap obrolan biasa); hanya "shelp profile" yang menampilkan bantuan.
module.exports = {
    name: 'help',
    aliases: [],
    alwaysOn: true,
    ignore: (args) => !Object.hasOwn(HELP, args[0]?.toLowerCase() ?? ""),
    async execute(message, args) {
        const text = HELP[args[0].toLowerCase()](cfg.PREFIX);
        return message.channel.send({ content: text, allowedMentions: { parse: [] } });
    }
};
