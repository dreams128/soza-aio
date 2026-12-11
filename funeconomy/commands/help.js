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

// Daftar command ekonomi seperti `owo help`, hanya kategori yang ada di bot ini.
const CATEGORIES = [
    ['🏅', 'Rankings', ['rank', 'my']],
    ['💰', 'Economy', ['cash', 'give', 'daily', 'quest', 'checklist', 'shop', 'buy', 'drop', 'pickup']],
    ['🌱', 'Animals', [
        'zoo', 'hunt', 'sell', 'sacrifice', 'battle', 'inv', 'equip', 'autohunt', 'dex', 'lootbox', 'crate', 'floot',
        'team', 'teams', 'weapon', 'rename', 'dismantle', 'boss', 'bosscrate', 'gem', 'pets', 'battlesetting'
    ]],
    ['🎲', 'Gambling', ['slots', 'coinflip', 'lottery', 'blackjack', 'snail', 'mines', 'highlow', 'roulette', 'race', 'prace', 'ice']],
    ['🎭', 'Social', ['marry', 'divorce', 'pray', 'profile', 'level']]
];
// Aksi (hug, pat, ...) dipakai dengan prefix teks "soza", bukan prefix ekonomi.
const FALLBACK_ACTIONS = ['hug', 'kiss', 'pat', 'cuddle', 'slap', 'bite', 'poke', 'lick', 'tickle', 'punch', 'highfive', 'handhold', 'bully', 'boop'];
function actionNames() {
    try { return Object.keys(require('../../commands/media/gifs2').interactions); } catch { return FALLBACK_ACTIONS; }
}
const codes = (names) => names.map((n) => `\`${n}\``).join(' ');

// Seperti OwO: teks pembuka di description, tiap kategori jadi field embed (judul biasa, emoji tampil besar).
function commandList(p) {
    return ['Here is the list of commands!', `For more info on profile, use \`${p}help profile\``].join('\n');
}

function commandFields() {
    const fields = CATEGORIES.map(([emoji, title, names]) => ({ name: `${emoji} ${title}`, value: `-# ${codes(names)}` }));
    fields.push({ name: '🤗 Actions', value: `-# ${codes(actionNames())}\n-# Actions use the \`soza\` prefix, e.g. \`soza hug @user\`` });
    return fields;
}

// "shelp" menampilkan daftar command; "shelp profile" menampilkan bantuan profile. "shelp <lainnya>" tidak membalas.
module.exports = {
    name: 'help',
    aliases: [],
    alwaysOn: true,
    ignore: (args) => args.length > 0 && !Object.hasOwn(HELP, args[0].toLowerCase()),
    commandList,
    commandFields,
    async execute(message, args, client) {
        if (!args.length) {
            return message.channel.send({
                embeds: [{
                    author: { name: 'Command List', icon_url: message.author.displayAvatarURL({ extension: 'png', size: 64 }) },
                    description: commandList(cfg.PREFIX),
                    fields: commandFields(),
                    color: 0x7ab8f5
                }],
                allowedMentions: { parse: [] }
            });
        }
        const text = HELP[args[0].toLowerCase()](cfg.PREFIX);
        return message.channel.send({ content: text, allowedMentions: { parse: [] } });
    }
};
