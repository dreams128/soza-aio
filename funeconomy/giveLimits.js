// Limit harian give berdasarkan level (tabel level 1-99; level 100+ memakai level 99).
const RECEIVE_BASE = { 1: 7785000, 2: 20660000, 3: 38675000, 4: 61830000, 5: 90125000, 6: 123560000, 7: 162135000, 8: 205850000, 9: 254705000 };

function limitsForLevel(level) {
    const L = Math.max(1, Math.min(99, Math.floor(Number(level) || 1)));
    if (L < 10) {
        const v = 64000 + 14000 * (L - 1);
        return { send: v, receive: v };
    }
    const t = Math.floor(L / 10);
    const i = L % 10;
    return {
        send: 5190000 + 5140000 * (t - 1) + 14000 * i,
        receive: RECEIVE_BASE[t] + 7000 * (t + 2) * i
    };
}

module.exports = { limitsForLevel };
