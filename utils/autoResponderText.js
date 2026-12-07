// Placeholders for AutoResponder text replies: {user} (mention), {username}, {emoji} (random emoji)
const EMOJIS = [
    '😀', '😂', '🤣', '😊', '😍', '😎', '🥳', '🤩', '😴', '🤔', '😅', '😇', '🙃', '😜', '🤗', '😏',
    '👍', '👏', '🙌', '💪', '🙏', '👀', '🔥', '✨', '💥', '🎉', '🎊', '🧨', '💯', '⭐', '🌟', '⚡',
    '❤️', '💖', '💜', '💙', '💚', '🧡', '💛', '🖤', '🌈', '🌸', '🌺', '🍀', '🍕', '🍔', '🍟', '🍩',
    '🍪', '🍰', '🍓', '🍉', '☕', '🎮', '🎧', '🎸', '🚀', '🎯', '🏆', '👑', '💎', '🐱', '🐶', '🦊',
    '🐼', '🐸', '🦄', '🐢', '🦋', '🌙', '☀️', '❄️'
];

const randomEmoji = () => EMOJIS[Math.floor(Math.random() * EMOJIS.length)];

function fillPlaceholders(text, message) {
    return String(text)
        .replace(/\{user\}/gi, `<@${message.author.id}>`)
        .replace(/\{username\}/gi, message.author.username)
        .replace(/\{emoji\}/gi, () => randomEmoji()); // every {emoji} gets its own random pick
}

module.exports = { fillPlaceholders, randomEmoji, EMOJIS };
