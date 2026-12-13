// Emberfall Tactics — content catalogue: classes, enemies, terrain, missions.
// All content is original and defined here so the roster can grow without touching the engine.

export const TERRAIN = {
  '.': { name: 'Plains',   cost: 1, def: 0, eva: 0,  color: '#7fa653', dark: '#6b9143', desc: 'Open ground.' },
  'R': { name: 'Road',     cost: 1, def: 0, eva: 0,  color: '#c2a878', dark: '#ab9263', desc: 'Fast, exposed.' },
  'F': { name: 'Forest',   cost: 2, def: 2, eva: 20, color: '#3e7040', dark: '#2f5c32', desc: '+2 DEF, +20 evasion. Costs 2 to enter.' },
  'M': { name: 'Mountain', cost: 3, def: 3, eva: 10, color: '#8d8578', dark: '#6f675a', desc: '+3 DEF, +1 range for ranged units. Costs 3.' },
  'W': { name: 'River',    cost: 99, def: 0, eva: 0, color: '#3d7ea6', dark: '#2f6690', desc: 'Impassable except to Druids and fliers.' },
  'B': { name: 'Bridge',   cost: 1, def: 0, eva: 0,  color: '#a9805a', dark: '#8a6845', desc: 'A crossing over the river.' },
  'S': { name: 'Shrine',   cost: 1, def: 1, eva: 0,  color: '#d8c690', dark: '#bfae76', desc: 'Heals 6 HP at the start of your activation.' },
  'V': { name: 'Village',  cost: 1, def: 1, eva: 10, color: '#b59a6a', dark: '#9a8054', desc: '+1 DEF, +10 evasion.' },
  'C': { name: 'Fort',     cost: 2, def: 3, eva: 10, color: '#9b968c', dark: '#7c776d', desc: '+3 DEF, heals 4 HP per activation.' },
  'L': { name: 'Lava',     cost: 2, def: 0, eva: 0,  color: '#c2512c', dark: '#9c3d20', desc: 'Burns for 5 HP when you end a move here.' },
  'D': { name: 'Dunes',    cost: 2, def: 0, eva: 10, color: '#d9bd7f', dark: '#c3a566', desc: 'Loose sand: costs 2, +10 evasion.' },
  'N': { name: 'Snowfield',cost: 2, def: 0, eva: 0,  color: '#dfe9ee', dark: '#c4d6de', desc: 'Deep snow: costs 2 to enter.' },
};

// ability kinds: heal, aoe, pierce, stun, poison, shield, lifedrain, volley, rally, summon-freeze
export const CLASSES = {
  knight:  { name:'Knight',     icon:'♞', hp:34, atk:11, def:6, mov:4, rng:[1,1], spd:6,  color:'#4a7fc9', ability:{name:'Shield Wall', kind:'shield', cd:3, desc:'Gain a 10 HP shield and +3 DEF until next activation.'} },
  lancer:  { name:'Lancer',     icon:'♜', hp:30, atk:12, def:4, mov:6, rng:[1,1], spd:9,  color:'#c9862e', ability:{name:'Piercing Charge', kind:'pierce', cd:3, desc:'Strike through the target: hits it and the unit behind it.'} },
  archer:  { name:'Archer',     icon:'➶', hp:24, atk:11, def:2, mov:5, rng:[2,3], spd:8,  color:'#5da24a', ability:{name:'Arrow Volley', kind:'volley', cd:4, desc:'Rain arrows on a 3×3 area at range 2–4.'} },
  pyro:    { name:'Pyromancer', icon:'♨', hp:22, atk:14, def:1, mov:4, rng:[1,2], spd:7,  color:'#d1542e', ability:{name:'Ember Nova', kind:'aoe', cd:4, desc:'Blast a 3×3 area and set survivors burning.'} },
  frost:   { name:'Frostweaver',icon:'❄', hp:23, atk:12, def:2, mov:4, rng:[1,2], spd:7,  color:'#57b6c9', ability:{name:'Deep Freeze', kind:'stun', cd:4, desc:'Freeze one enemy: it loses its next activation.'} },
  cleric:  { name:'Cleric',     icon:'✚', hp:25, atk:8,  def:3, mov:4, rng:[1,2], spd:6,  color:'#e3d9b8', ability:{name:'Mend', kind:'heal', cd:2, desc:'Restore 14 HP to an ally within range 3.'} },
  rogue:   { name:'Rogue',      icon:'♟', hp:26, atk:12, def:3, mov:6, rng:[1,1], spd:11, color:'#7a4fa3', ability:{name:'Venom Blade', kind:'poison', cd:3, desc:'Strike and poison: 4 HP per activation for 3 turns.'} },
  druid:   { name:'Druid',      icon:'♣', hp:27, atk:10, def:3, mov:5, rng:[1,2], spd:8,  color:'#3f8f6e', ability:{name:'Wild Rally', kind:'rally', cd:4, desc:'Allies within 2 tiles heal 6 and gain +2 ATK. Crosses rivers.'} , swim:true},
};

export const ENEMIES = {
  goblin:  { name:'Goblin Skirmisher', icon:'♟', hp:18, atk:8,  def:1, mov:5, rng:[1,1], spd:10, color:'#6a9a3f' },
  skeleton:{ name:'Skeleton',          icon:'☠', hp:20, atk:9,  def:2, mov:4, rng:[1,1], spd:5,  color:'#cfc9b8' },
  orc:     { name:'Orc Brute',         icon:'♜', hp:36, atk:13, def:4, mov:4, rng:[1,1], spd:5,  color:'#4f7a3a' },
  darkarcher:{name:'Dark Archer',      icon:'➶', hp:22, atk:11, def:2, mov:5, rng:[2,3], spd:8,  color:'#5a4a6e' },
  warg:    { name:'Warg Rider',        icon:'♞', hp:26, atk:12, def:3, mov:7, rng:[1,1], spd:10, color:'#8a6a4a' },
  necro:   { name:'Necromancer',       icon:'♱', hp:24, atk:13, def:2, mov:4, rng:[1,2], spd:7,  color:'#3a3a5e', ability:{name:'Soul Drain', kind:'lifedrain', cd:3, desc:'Drains HP from the target.'} },
  witch:   { name:'Hex Witch',         icon:'☾', hp:22, atk:12, def:1, mov:4, rng:[1,2], spd:8,  color:'#9a3a7a', ability:{name:'Withering Hex', kind:'poison', cd:3, desc:'Poisons the target.'} },
  spider:  { name:'Cave Spider',       icon:'✸', hp:24, atk:11, def:2, mov:6, rng:[1,1], spd:11, color:'#4a4a4a', ability:{name:'Venom Bite', kind:'poison', cd:3, desc:'Poisons the target.'} },
  golem:   { name:'Stone Golem',       icon:'⬢', hp:48, atk:14, def:8, mov:3, rng:[1,1], spd:3,  color:'#7d7668' },
  warlord: { name:'Warlord Brakka',    icon:'♛', hp:58, atk:16, def:6, mov:5, rng:[1,1], spd:8,  color:'#b03a2e', boss:true, ability:{name:'Cleave', kind:'aoe', cd:3, desc:'Hits every adjacent enemy.'} },
};

export const HEROES = [
  { cls:'knight', name:'Ser Aldric' }, { cls:'archer', name:'Wren' },
  { cls:'pyro', name:'Cinder' },      { cls:'cleric', name:'Sister Mael' },
  { cls:'rogue', name:'Vex' },        { cls:'lancer', name:'Torvald' },
  { cls:'frost', name:'Isolde' },     { cls:'druid', name:'Rowan' },
];

export const MISSIONS = [
  {
    id:1, name:'Mission I — The Ford at Emberfall', objective:'Rout the raiders: defeat every enemy.',
    kind:'rout', par:8,
    map:[
      '....FF....FF..',
      '..FF....RR....',
      '....WW.BB..F..',
      '.V..WW.BB.....',
      '....WW.BB..M..',
      '..F.WW.BB..MM.',
      '....WW....F...',
      '.FF.WW.BB.....',
      '....WW.BB..V..',
      'S...WW....FF..',
    ],
    party:[[1,2],[1,4],[0,6],[1,7],[2,8],[0,3]],
    foes:[['goblin',11,1],['goblin',12,3],['darkarcher',12,5],['orc',11,7],['goblin',10,8],['warg',12,8],['skeleton',9,2]],
  },
  {
    id:2, name:'Mission II — Shrine of the Nine Banners', objective:'Defend the shrine: survive 7 rounds, or rout the horde.',
    kind:'survive', rounds:7, par:7,
    map:[
      'FF....MM....FF',
      '.F..FF....FF..',
      '....F.SS.F....',
      '..R...SS...R..',
      '.RRR..CC..RRR.',
      '....F.CC.F....',
      '..FF......FF..',
      '.F..V....V..F.',
      '....FF..FF....',
      'FF..........FF',
    ],
    party:[[5,4],[8,4],[6,6],[7,6],[4,5],[9,5],[6,8]],
    foes:[['skeleton',1,1],['skeleton',12,1],['necro',7,0],['goblin',0,5],['goblin',13,5],['darkarcher',2,8],['darkarcher',11,8],['orc',7,9],['spider',0,9]],
  },
  {
    id:3, name:'Mission III — The Ashen Caldera', objective:'Slay Warlord Brakka on his lava throne.',
    kind:'boss', par:10,
    map:[
      'MM...LL...MM..',
      '.M..LLLL....M.',
      '....LL..FF....',
      '..FF....FF..V.',
      '.F..R..R....F.',
      '....R..R..FF..',
      '..V.R..R......',
      '....R..R..F...',
      '.FF.R..R....FF',
      'S...R..R.....S',
    ],
    party:[[5,8],[8,8],[4,9],[9,9],[6,9],[7,9],[3,8],[10,8]],
    foes:[['warlord',7,1],['golem',6,2],['golem',8,2],['witch',4,1],['witch',10,1],['warg',2,4],['warg',11,4],['orc',5,4],['orc',9,4],['darkarcher',7,0]],
  },
  {
    id:4, name:'Mission IV — Winter Siege of Karhold', objective:'Seize the fort: end an activation on a fort tile after round 3, or rout the garrison.',
    kind:'seize', par:9,
    map:[
      'NN..FF.CC.FFNN',
      '.N..F..CC..F.N',
      '..NN...RR...NN',
      '.FF.NN.RR.NN..',
      '....NN.RR..FF.',
      '..V....RR.....',
      '.FF.NN.RR.NN..',
      '....NN.RR...V.',
      '..FF...RR.FF..',
      'NN.....RR...NN',
    ],
    party:[[5,8],[8,8],[4,9],[9,9],[6,9],[7,9],[3,7],[10,7]],
    foes:[['orc',6,2],['orc',7,2],['darkarcher',5,1],['darkarcher',8,1],['necro',7,0],['golem',6,0],['warg',2,3],['warg',11,3],['skeleton',4,4],['skeleton',9,4],['witch',7,3]],
  },
];
