/* Superpowers, for World matches only. Everything that balances them is in this file, and the server and the game both read it.
   uses: how often one pickup can be used. ms: how long it works. cool: the wait after it ends before any power can be used again. */
export const POWERS = {
  dash: { name: 'Lightning Dash', text: 'Shoot forward in the direction you move', color: 0x7fd9ff, uses: 3, ms: 0, cool: 2600, far: 6.5 },
  guard: { name: 'Energy Shield', text: 'Soaks up damage for 5 seconds', color: 0x4f9dff, uses: 1, ms: 5000, cool: 9000, soak: 110 },
  ghost: { name: 'Ghost Mode', text: 'Hard to see for 6 seconds. Firing shows you', color: 0xb9a8ff, uses: 1, ms: 6000, cool: 9000, reveal: 900, botSight: 7 },
  leap: { name: 'Gravity Jump', text: 'Jump much higher for 8 seconds', color: 0x9dff6a, uses: 1, ms: 8000, cool: 7000, jump: 1.42, gravity: 0.72, air: 2.4 },
  frost: { name: 'Frost Blast', text: 'An ice wave that slows everyone close by', color: 0xa8f0ff, uses: 2, ms: 0, cool: 7000, radius: 7.5, slowMs: 2600, slow: 0.55 },
  pull: { name: 'Gravity Pull', text: 'Throw an orb that pulls opponents in', color: 0xd06bff, uses: 1, ms: 3200, cool: 9000, radius: 7, reach: 11, speed: 3, near: 1.3 },
  second: { name: 'Second Chance', text: 'Saves you once, for the next 20 seconds', color: 0xffc14d, uses: 1, ms: 20000, cool: 12000, heal: 40, safeMs: 900 },
  drive: { name: 'Overdrive', text: 'Run and reload faster for 6 seconds', color: 0xff6a3d, uses: 1, ms: 6000, cool: 9000, speed: 1.32, reload: 0.55 },
};
export const POWER_IDS = Object.keys(POWERS);
/* backMs: how long a spot stays empty after someone took what was there. first: how long after the start they appear. */
export const POWER_SPAWN = { backMs: 18000, first: 4000 };
/* Where they lie on each map: x, z and how high the floor is there. */
export const POWER_SPOTS = {
  arena: [[3.4, 18.4, 0], [-3.4, -18.4, 0], [-17.4, 4.4, 0], [17.4, -4.4, 0]],
  frost: [[11.4, 3.2, null], [-16.4, -7.4, null], [3.4, -30, null], [-15.6, 25.4, null], [32.4, 13.4, null], [-2, 11.6, 2.4]],
  harbor: [[-29.4, -17.8, 0], [24.4, -18.6, 0], [-3.4, 3.8, 1.05], [22.4, 4.6, 0], [-3, 38.2, 2.4], [-0.3, -0.6, -3.2], [-31.8, 32, 0], [-20.4, -5.8, 0]],
};
/* The code for a power in the messages about where everyone is. 0 is none, and 16 is added while a ghost can be seen. */
export const codeOf = (id) => POWER_IDS.indexOf(id) + 1;
export const powerOf = (code) => POWER_IDS[(code & 15) - 1] ?? null;
