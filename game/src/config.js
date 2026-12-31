// Shared constants for Mint & Ember Curling: rink geometry, teams and tuning.
// The sheet is drawn left (hack) to right (house) on a 1280x720 stage.

export const W = 1280;
export const H = 720;

export const SHEET = {
  left: 70,
  right: 1210,
  top: 138,
  bottom: 582,
  hackX: 168,
  hogX: 742,
  teeX: 1046,
  backX: 1162,
  centreY: 360,
  houseR: 112,
};

export const STONE_R = 17;
// Real four-player curling: eight stones per team per end (lead, second,
// third and skip throw two each), sixteen stones in all.
export const STONES_PER_END = 8;
// Standard matches run eight ends; a quick four-end game is on the title
// screen for a shorter sitting. TOTAL_ENDS is the standard length.
export const TOTAL_ENDS = 8;
export const MATCH_LENGTHS = {
  quick: { label: 'Quick · 4 ends', ends: 4 },
  standard: { label: 'Standard · 8 ends', ends: 8 },
};
// Throwing order within a team: two stones each, skip last with the hammer
// stones. The skip calls the line from the house for the other three.
export const ROLES = ['Lead', 'Second', 'Third', 'Skip'];
export function roleForStone(stoneNo) {
  // stoneNo is 1-based within the team.
  return ROLES[Math.min(3, Math.floor((stoneNo - 1) / 2))];
}

// Throw speed range in px/s. Draw weight to the tee is about 610.
export const MIN_SPEED = 350;
export const MAX_SPEED = 800;
// Ice friction as a constant deceleration, px/s^2.
export const FRICTION = 208;
// Lateral curl acceleration at full spin, px/s^2.
export const CURL = 24;

export const TEAMS = [
  {
    id: 0,
    name: 'Mint',
    handle: '#19c2a6',
    handleDark: '#0d7d6a',
    glow: 'rgba(25,194,166,0.55)',
    text: '#7ef0d8',
    roster: { Lead: 'Wren', Second: 'Alba', Third: 'Juno', Skip: 'You' },
  },
  {
    id: 1,
    name: 'Ember',
    handle: '#ff7a3c',
    handleDark: '#c24e17',
    glow: 'rgba(255,122,60,0.55)',
    text: '#ffb287',
    roster: { Lead: 'Flint', Second: 'Cinder', Third: 'Sable', Skip: 'Ember' },
  },
];

export const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

// Ember skip strength. Error scales the human-sized miss in line and weight;
// candidates is how many simulated shots the AI weighs before calling one.
export const DIFFICULTIES = {
  club: { label: 'Club', error: 1.9, candidates: 18 },
  pro: { label: 'Pro', error: 0.95, candidates: 42 },
  championship: { label: 'Championship', error: 0.38, candidates: 84 },
};
