/*
 * Based on OwO Bot by Christopher Thai, CC BY-NC-SA 4.0
 * (https://github.com/ChristopherBThai/Discord-OwO-Bot), adapted for this bot.
 */

const BuffInterface = require('../BuffInterface.js');
const Logs = require('../util/logUtil.js');

const Taunt = class Taunt extends BuffInterface {
	init() {
		this.id = 1;
		this.name = 'Taunt';
		this.debuff = false;
		this.emoji = '📢';
		this.statDesc =
			'Taunts the enemy team and forces all opponents to attack this animal. Reduces incoming damage by **?**%';
		this.qualityList = [[30, 50]];
	}

	// Defense Buff: tidak bisa dipasang kalau hewan sudah punya Defense Buff lain (Defense Up, Thorn Tether)
	static hasOtherDefenseBuff(animal) {
		return animal.buffs.some((b) => !b.markedForDeath && b.id !== 1 && [4, 20].includes(b.id));
	}

	// Override
	bind(animal, duration, tags) {
		if (Taunt.hasOtherDefenseBuff(animal)) return;
		super.bind(animal, duration, tags);
	}

	enemyChooseAttack(animal, _attacker, _ally, _enemy) {
		if (animal.stats.hp[0] > 0) return animal;
	}

	attacked(animal, attacker, damage, _type, _last) {
		let logs = new Logs();

		let negate = ((damage[0] + damage[1]) * this.stats[0]) / 100;
		damage[1] -= negate;

		logs.push(`[TAUNT] ${animal.nickname} negated ${Math.round(negate)} damage`);
		return logs;
	}
};

module.exports = Taunt;
