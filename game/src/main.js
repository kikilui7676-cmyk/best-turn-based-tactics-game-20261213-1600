// Emberfall Tactics — turn-based tactics engine.
// Initiative-order activations (fastest first), terrain-aware movement,
// damage forecasts, class abilities, status effects, enemy AI, campaign.
import { TERRAIN, CLASSES, ENEMIES, HEROES, MISSIONS } from './data.js';
import { sfx, setMuted, isMuted } from './audio.js';

const W = 14, H = 10, TILE = 50;
const $ = id => document.getElementById(id);
const canvas = $('board'), ctx = canvas.getContext('2d');
canvas.width = W * TILE; canvas.height = H * TILE;

// deterministic RNG so shot scenes and replays are stable
let seed = 1234567;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));

let S = null;            // battle state
let screen = 'menu';     // menu | battle
let particles = [], floaters = [], cursor = { x: 0, y: 0 };
let hover = null, animT = 0;
let campaign = loadCampaign();

function loadCampaign() {
  try { return JSON.parse(localStorage.getItem('emberfall') || '{"unlocked":1,"scores":{}}'); }
  catch { return { unlocked: 1, scores: {} }; }
}
function saveCampaign() { try { localStorage.setItem('emberfall', JSON.stringify(campaign)); } catch {} }

function makeUnit(side, key, name, x, y) {
  const base = side === 'player' ? CLASSES[key] : ENEMIES[key];
  return { id: Math.random().toString(36).slice(2, 8), side, key, name, x, y,
    hp: base.hp, maxhp: base.hp, atk: base.atk, def: base.def, mov: base.mov,
    rng: base.rng, spd: base.spd, icon: base.icon, color: base.color,
    clsName: base.name, ability: base.ability || null, swim: !!base.swim, boss: !!base.boss,
    cd: 0, shield: 0, status: {}, moved: false, acted: false, alive: true, flash: 0 };
}

function startMission(idx, opts = {}) {
  const m = MISSIONS[idx];
  seed = opts.seed ?? (987654 + idx * 7919);
  const units = [];
  m.party.forEach(([x, y], i) => units.push(makeUnit('player', HEROES[i].cls, HEROES[i].name, x, y)));
  m.foes.forEach(([k, x, y]) => units.push(makeUnit('enemy', k, ENEMIES[k].name, x, y)));
  S = { mission: m, idx, units, round: 1, queue: [], qi: -1, current: null,
        mode: 'idle', reach: new Map(), targets: [], forecast: null, abilityMode: false,
        log: [], kills: 0, losses: 0, over: false, busy: false, startedAt: Date.now() };
  screen = 'battle';
  $('menu').style.display = 'none'; $('battle').style.display = 'grid';
  log(`⚔ ${m.name}`); log(m.objective);
  newRound();
  if (opts.setup) opts.setup();
  refresh();
}

function log(t) { if (S) { S.log.unshift(t); S.log = S.log.slice(0, 40); } }
const tileAt = (x, y) => S.mission.map[y][x];
const terr = (x, y) => TERRAIN[tileAt(x, y)];
const unitAt = (x, y) => S.units.find(u => u.alive && u.x === x && u.y === y);
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const alive = side => S.units.filter(u => u.alive && u.side === side);

function newRound() {
  S.queue = S.units.filter(u => u.alive).sort((a, b) => b.spd - a.spd || (a.side === 'player' ? -1 : 1));
  S.qi = -1;
  log(`— Round ${S.round} —`);
  nextActivation();
}

function nextActivation() {
  if (checkEnd()) return;
  S.forecast = null; S.abilityMode = false; S.targets = [];
  do { S.qi++; } while (S.qi < S.queue.length && !S.queue[S.qi].alive);
  if (S.qi >= S.queue.length) { S.round++; newRound(); return; }
  const u = S.current = S.queue[S.qi];
  u.moved = false; u.acted = false;
  if (u.cd > 0) u.cd--;
  // start-of-activation effects
  const t = tileAt(u.x, u.y);
  if (t === 'S') heal(u, 6, 'shrine');
  if (t === 'C') heal(u, 4, 'fort');
  if (u.status.burn) { damage(u, 4, null, 'burning'); u.status.burn--; }
  if (u.status.poison) { damage(u, 4, null, 'poison'); u.status.poison--; }
  if (!u.alive) { nextActivation(); return; }
  if (u.status.stun) { u.status.stun = 0; log(`❄ ${u.name} is frozen and loses the activation!`); refresh(); setTimeout(nextActivation, 650); return; }
  cursor = { x: u.x, y: u.y };
  computeReach(u);
  sfx.turn();
  refresh();
  if (u.side === 'enemy' && !S.shotMode) { S.busy = true; setTimeout(() => enemyTurn(u), 620); }
}

function computeReach(u) {
  S.reach = new Map(); S.reach.set(u.x + ',' + u.y, 0);
  const frontier = [[u.x, u.y, 0]];
  while (frontier.length) {
    const [x, y, c] = frontier.shift();
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const tr = terr(nx, ny);
      let cost = tr.cost;
      if (tileAt(nx, ny) === 'W' && u.swim) cost = 2;
      if (cost >= 99) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ.side !== u.side) continue; // cannot pass through enemies
      const nc = c + cost, key = nx + ',' + ny;
      if (nc <= u.mov && (S.reach.get(key) ?? 99) > nc) { S.reach.set(key, nc); frontier.push([nx, ny, nc]); }
    }
  }
  // cannot END on an occupied tile
  for (const key of [...S.reach.keys()]) {
    const [x, y] = key.split(',').map(Number);
    const occ = unitAt(x, y);
    if (occ && occ !== u) S.reach.delete(key);
  }
  updateTargets();
}

function rangeOf(u) {
  let [lo, hi] = u.rng;
  if (tileAt(u.x, u.y) === 'M' && hi > 1) hi += 1; // high ground extends ranged fire
  return [lo, hi];
}
function updateTargets() {
  const u = S.current; S.targets = [];
  if (!u || u.acted) return;
  if (S.abilityMode && u.ability) {
    const k = u.ability.kind;
    if (k === 'heal') S.targets = alive(u.side).filter(a => dist(u, a) <= 3 && a.hp < a.maxhp);
    else if (k === 'shield' || k === 'rally') S.targets = [u];
    else if (k === 'volley') S.targets = S.units.filter(a => a.alive && a.side !== u.side && dist(u, a) >= 2 && dist(u, a) <= 4);
    else S.targets = S.units.filter(a => a.alive && a.side !== u.side && dist(u, a) >= u.rng[0] && dist(u, a) <= u.rng[1] + (k === 'aoe' ? 1 : 0));
  } else {
    const [lo, hi] = rangeOf(u);
    S.targets = S.units.filter(a => a.alive && a.side !== u.side && dist(u, a) >= lo && dist(u, a) <= hi);
  }
}

function forecastCalc(att, def) {
  const tDef = terr(def.x, def.y).def, eva = terr(def.x, def.y).eva;
  const hit = Math.max(45, Math.min(98, 92 - eva + (att.key === 'rogue' ? 6 : 0)));
  const dmg = Math.max(1, att.atk + (att.status.rally ? 2 : 0) - def.def - tDef);
  const crit = att.key === 'rogue' ? 25 : 10;
  let counter = null;
  const [lo, hi] = rangeOf(def), d = dist(att, def);
  if (d >= lo && d <= hi && def.hp - dmg > 0)
    counter = { dmg: Math.max(1, def.atk - att.def - terr(att.x, att.y).def),
                hit: Math.max(45, Math.min(98, 92 - terr(att.x, att.y).eva)) };
  return { att, def, dmg, hit, crit, counter };
}

function floater(x, y, text, color) { floaters.push({ x, y, text, color, t: 0 }); }
function burst(x, y, color, n = 16) {
  for (let i = 0; i < n; i++) particles.push({ x: x * TILE + 25, y: y * TILE + 25,
    vx: (rnd() - .5) * 4, vy: -rnd() * 3.4, life: 1, color, r: 2 + rnd() * 3 });
}
function heal(u, amt, why) {
  if (!u.alive || u.hp >= u.maxhp) return;
  const real = Math.min(amt, u.maxhp - u.hp); u.hp += real;
  floater(u.x, u.y, '+' + real, '#7fe08a'); burst(u.x, u.y, '#7fe08a', 8);
  log(`✚ ${u.name} recovers ${real} HP (${why}).`);
}
function damage(u, amt, src, why = '') {
  if (!u.alive) return 0;
  let left = amt;
  if (u.shield > 0) { const absorbed = Math.min(u.shield, left); u.shield -= absorbed; left -= absorbed; }
  u.hp -= left; u.flash = 1;
  floater(u.x, u.y, '-' + amt, why ? '#ffb84d' : '#ff6b5e');
  burst(u.x, u.y, '#e0483a', 10);
  if (u.hp <= 0) {
    u.hp = 0; u.alive = false; burst(u.x, u.y, u.color, 26); sfx.death();
    log(`💀 ${u.name} (${u.clsName}) falls${src ? ' to ' + src.name : ''}!`);
    if (u.side === 'enemy') S.kills++; else S.losses++;
  }
  return left;
}

function strike(att, def, opts = {}) {
  const f = forecastCalc(att, def);
  const isRanged = dist(att, def) > 1;
  if (att.key === 'pyro' || att.key === 'frost' || att.key === 'necro' || att.key === 'witch') sfx.magic();
  else if (isRanged) sfx.bow(); else sfx.sword();
  if (rnd() * 100 > f.hit && !opts.sure) { floater(def.x, def.y, 'MISS', '#cfd8e3'); log(`${att.name} misses ${def.name}.`); return; }
  let dmg = f.dmg + ri(-1, 2);
  const crit = rnd() * 100 < f.crit;
  if (crit) { dmg = Math.round(dmg * 1.5); sfx.crit(); floater(def.x, def.y - .4, 'CRIT!', '#ffd94d'); }
  log(`${att.name} hits ${def.name} for ${Math.max(1, dmg)}${crit ? ' (critical!)' : ''}.`);
  damage(def, Math.max(1, dmg), att);
  if (opts.poison && def.alive) { def.status.poison = 3; log(`☠ ${def.name} is poisoned!`); }
  if (opts.burn && def.alive) { def.status.burn = 2; log(`♨ ${def.name} is burning!`); }
  if (opts.drain && att.alive) heal(att, Math.ceil(dmg / 2), 'soul drain');
  // counterattack
  if (!opts.noCounter && def.alive && f.counter && rnd() * 100 <= f.counter.hit) {
    log(`${def.name} counterattacks for ${f.counter.dmg}!`);
    damage(att, f.counter.dmg, def);
  }
}

function useAbility(u, target) {
  const ab = u.ability; if (!ab || u.cd > 0) return;
  u.cd = ab.cd; u.acted = true; S.abilityMode = false;
  log(`✦ ${u.name} uses ${ab.name}!`);
  switch (ab.kind) {
    case 'shield': u.shield += 10; u.def += 0; floater(u.x, u.y, '🛡 +10', '#9fd0ff'); sfx.magic(); break;
    case 'heal': sfx.heal(); heal(target, 14, ab.name); break;
    case 'rally': sfx.heal(); alive(u.side).filter(a => dist(u, a) <= 2).forEach(a => { heal(a, 6, ab.name); a.status.rally = 2; }); break;
    case 'stun': sfx.magic(); strike(u, target, { noCounter: true }); if (target.alive) { target.status.stun = 1; log(`❄ ${target.name} is frozen solid!`); } break;
    case 'poison': strike(u, target, { poison: true }); break;
    case 'lifedrain': strike(u, target, { drain: true, noCounter: true }); break;
    case 'pierce': {
      strike(u, target);
      const dx = Math.sign(target.x - u.x), dy = Math.sign(target.y - u.y);
      const behind = unitAt(target.x + dx, target.y + dy);
      if (behind && behind.side !== u.side) { log(`The lance punches through into ${behind.name}!`); damage(behind, Math.max(1, u.atk - behind.def), u); }
      break; }
    case 'aoe': case 'volley': {
      sfx.fire();
      const cx = target.x, cy = target.y;
      for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        burst(x, y, ab.kind === 'aoe' ? '#ff8a3d' : '#d8e6a0', 7);
        const v = unitAt(x, y);
        if (v && v.side !== u.side) {
          const d = Math.max(1, u.atk - 2 - v.def - terr(x, y).def);
          log(`${v.name} is caught in ${ab.name} for ${d}.`);
          damage(v, d, u);
          if (ab.kind === 'aoe' && v.alive) v.status.burn = 2;
        }
      }
      break; }
  }
  endActivation();
}

function endActivation() {
  if (checkEnd()) { refresh(); return; }
  S.busy = false;
  refresh();
  setTimeout(nextActivation, S.shotMode ? 0 : 420);
}

function checkEnd() {
  if (!S || S.over) return S?.over;
  const m = S.mission;
  const foes = alive('enemy'), party = alive('player');
  let win = null, why = '';
  if (party.length === 0) { win = false; why = 'The company has fallen.'; }
  else if (m.kind === 'boss' && !foes.some(u => u.boss)) { win = true; why = 'Warlord Brakka is slain!'; }
  else if (foes.length === 0) { win = true; why = 'Every enemy is defeated.'; }
  else if (m.kind === 'survive' && S.round > m.rounds) { win = true; why = 'The shrine still stands at dawn.'; }
  else if (m.kind === 'seize' && S.round >= 3 && party.some(u => tileAt(u.x, u.y) === 'C')) { win = true; why = 'The fort of Karhold is seized!'; }
  if (win === null) return false;
  S.over = true; S.win = win; S.why = why;
  const survivors = party.length, hpLeft = party.reduce((s, u) => s + u.hp, 0);
  S.score = win ? Math.max(100, 1000 + survivors * 150 + hpLeft * 4 + S.kills * 60 - (S.round - 1) * 70 - S.losses * 200) : S.kills * 60;
  S.rank = !win ? '—' : S.score >= 1900 ? 'S' : S.score >= 1500 ? 'A' : S.score >= 1100 ? 'B' : 'C';
  if (win) {
    sfx.win();
    campaign.unlocked = Math.max(campaign.unlocked, Math.min(MISSIONS.length, S.idx + 2));
    if ((campaign.scores[m.id] || 0) < S.score) campaign.scores[m.id] = S.score;
    saveCampaign();
  } else sfx.lose();
  log(win ? `🏆 VICTORY — ${why}` : `☠ DEFEAT — ${why}`);
  showEnd();
  return true;
}

// ---------- enemy AI ----------
function enemyTurn(u) {
  if (S.over || !u.alive) { S.busy = false; nextActivation(); return; }
  const foes = alive('player');
  if (!foes.length) { endActivation(); return; }
  // choose best attack from current tile or after moving
  const [lo, hi] = rangeOf(u);
  const inRange = foes.filter(f => dist(u, f) >= lo && dist(u, f) <= hi)
                      .sort((a, b) => a.hp - b.hp);
  const tryAbility = u.ability && u.cd === 0 && rnd() < 0.55;
  if (inRange.length) {
    const t = inRange[0];
    if (tryAbility && ['poison','lifedrain','aoe'].includes(u.ability.kind)) useAbility(u, t);
    else { strike(u, t); u.acted = true; endActivation(); }
    refresh(); return;
  }
  // move toward nearest foe (prefer tiles that put a foe in range, then defensive terrain)
  computeReach(u);
  let best = null, bestScore = -1e9;
  for (const key of S.reach.keys()) {
    const [x, y] = key.split(',').map(Number);
    const dMin = Math.min(...foes.map(f => Math.abs(f.x - x) + Math.abs(f.y - y)));
    const canHit = foes.some(f => { const d = Math.abs(f.x - x) + Math.abs(f.y - y); return d >= lo && d <= hi; });
    const score = (canHit ? 100 : 0) - dMin * 6 + terr(x, y).def * 3 + (tileAt(x, y) === 'L' ? -30 : 0);
    if (score > bestScore) { bestScore = score; best = { x, y }; }
  }
  if (best && (best.x !== u.x || best.y !== u.y)) {
    u.x = best.x; u.y = best.y; u.moved = true; sfx.move();
    if (tileAt(u.x, u.y) === 'L') damage(u, 5, null, 'lava');
    log(`${u.name} advances.`);
    refresh();
  }
  setTimeout(() => {
    if (!u.alive || S.over) { endActivation(); return; }
    const t2 = alive('player').filter(f => dist(u, f) >= lo && dist(u, f) <= hi).sort((a, b) => a.hp - b.hp)[0];
    if (t2) { if (tryAbility && u.ability) useAbility(u, t2); else { strike(u, t2); u.acted = true; endActivation(); } }
    else { u.acted = true; endActivation(); }
    refresh();
  }, S.shotMode ? 0 : 480);
}

// ---------- player input ----------
function playerClick(x, y) {
  const u = S.current;
  if (!u || u.side !== 'player' || S.busy || S.over) return;
  cursor = { x, y };
  const clicked = unitAt(x, y);
  // confirm forecast by clicking the target again
  if (S.forecast && clicked === S.forecast.def) { doAttack(); return; }
  if (clicked && S.targets.includes(clicked)) {
    if (S.abilityMode) { useAbility(u, clicked); refresh(); return; }
    S.forecast = forecastCalc(u, clicked); sfx.select(); refresh(); return;
  }
  if (clicked && clicked.side === 'player' && S.abilityMode && u.ability?.kind === 'heal') { useAbility(u, clicked); refresh(); return; }
  if (!u.moved && !u.acted && S.reach.has(x + ',' + y) && (x !== u.x || y !== u.y)) {
    u.x = x; u.y = y; u.moved = true; S.forecast = null; sfx.move();
    if (tileAt(x, y) === 'L') damage(u, 5, null, 'lava');
    log(`${u.name} moves to ${terr(x, y).name}.`);
    computeReach(u); updateTargets(); refresh();
    if (checkEnd()) refresh();
    return;
  }
  sfx.select(); refresh();
}
function doAttack() {
  const u = S.current, f = S.forecast; if (!f) return;
  S.forecast = null; u.acted = true;
  strike(u, f.def);
  endActivation();
}
function waitTurn() {
  const u = S.current; if (!u || u.side !== 'player' || S.busy) return;
  log(`${u.name} waits.`);
  if (tileAt(u.x, u.y) === 'S') heal(u, 4, 'shrine');
  u.acted = true; endActivation();
}
function toggleAbility() {
  const u = S.current;
  if (!u || u.side !== 'player' || !u.ability || u.cd > 0 || u.acted) return;
  if (u.ability.kind === 'shield' || u.ability.kind === 'rally') { useAbility(u, u); refresh(); return; }
  S.abilityMode = !S.abilityMode; S.forecast = null; updateTargets(); sfx.select(); refresh();
}

// ---------- rendering ----------
function hash2(x, y) { let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; }
function draw() {
  requestAnimationFrame(draw);
  animT += 0.016;
  if (screen !== 'battle' || !S) return;
  const u = S.current;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = terr(x, y), px = x * TILE, py = y * TILE;
    ctx.fillStyle = (x + y) % 2 ? t.color : t.dark;
    ctx.fillRect(px, py, TILE, TILE);
    // deterministic texture speckles + terrain glyphs
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    for (let i = 0; i < 3; i++) ctx.fillRect(px + 6 + hash2(x * 3 + i, y) * 38, py + 6 + hash2(x, y * 3 + i) * 38, 3, 2);
    drawTerrainGlyph(tileAt(x, y), px, py, x, y);
    ctx.strokeStyle = 'rgba(20,26,18,0.25)'; ctx.strokeRect(px + .5, py + .5, TILE - 1, TILE - 1);
  }
  // movement range
  if (u && u.side === 'player' && !u.moved && !u.acted && !S.over) {
    ctx.fillStyle = 'rgba(70,150,255,0.52)';
    for (const key of S.reach.keys()) { const [x, y] = key.split(',').map(Number);
      ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(160,210,255,0.85)'; ctx.strokeRect(x * TILE + 2.5, y * TILE + 2.5, TILE - 5, TILE - 5); }
    // attack-range ring from the acting unit's tile
    const [rlo, rhi] = rangeOf(u);
    ctx.fillStyle = 'rgba(255,80,55,0.20)';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = Math.abs(x - u.x) + Math.abs(y - u.y);
      if (d >= rlo && d <= rhi) ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // attack / ability targets
  const pulse = 0.55 + Math.sin(animT * 6) * 0.25;
  for (const t of S.targets) {
    ctx.fillStyle = S.abilityMode ? `rgba(190,120,255,${pulse * .55})` : `rgba(255,70,50,${pulse * .55})`;
    ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = S.abilityMode ? '#c07dff' : '#ff5040'; ctx.lineWidth = 2;
    ctx.strokeRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4); ctx.lineWidth = 1;
  }
  // cursor + hover
  ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2;
  ctx.strokeRect(cursor.x * TILE + 1, cursor.y * TILE + 1, TILE - 2, TILE - 2); ctx.lineWidth = 1;
  if (hover) { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.strokeRect(hover.x * TILE + 3, hover.y * TILE + 3, TILE - 6, TILE - 6); }
  // units
  for (const un of S.units) if (un.alive) drawUnit(un);
  // particles & floaters
  particles = particles.filter(p => p.life > 0);
  for (const p of particles) { p.x += p.vx; p.y += p.vy; p.vy += .12; p.life -= .03;
    ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
  floaters = floaters.filter(f => f.t < 1.4);
  ctx.font = 'bold 17px system-ui'; ctx.textAlign = 'center';
  for (const f of floaters) { f.t += .016;
    ctx.globalAlpha = Math.max(0, 1.4 - f.t);
    ctx.fillStyle = '#10140f'; ctx.fillText(f.text, f.x * TILE + 26, f.y * TILE + 6 - f.t * 26);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x * TILE + 25, f.y * TILE + 5 - f.t * 26);
    ctx.globalAlpha = 1; }
}
function drawTerrainGlyph(ch, px, py, x, y) {
  ctx.save(); ctx.translate(px, py);
  if (ch === 'F') { ctx.fillStyle = '#24492a';
    for (const [ox, oy, s] of [[14, 30, 13], [30, 24, 16], [22, 38, 11]]) {
      ctx.beginPath(); ctx.moveTo(ox, oy - s); ctx.lineTo(ox - s * .55, oy); ctx.lineTo(ox + s * .55, oy); ctx.fill(); }
    ctx.fillStyle = '#5a4030'; ctx.fillRect(28, 38, 4, 7); }
  else if (ch === 'M') { ctx.fillStyle = '#6f675a';
    ctx.beginPath(); ctx.moveTo(6, 42); ctx.lineTo(25, 10); ctx.lineTo(44, 42); ctx.fill();
    ctx.fillStyle = '#eef3f6'; ctx.beginPath(); ctx.moveTo(19, 20); ctx.lineTo(25, 10); ctx.lineTo(31, 20); ctx.lineTo(25, 24); ctx.fill(); }
  else if (ch === 'W') { ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) { ctx.beginPath();
      const yy = 16 + i * 16 + Math.sin(animT * 2 + x + y) * 2;
      ctx.moveTo(6, yy); ctx.quadraticCurveTo(18, yy - 5, 25, yy); ctx.quadraticCurveTo(33, yy + 5, 44, yy); ctx.stroke(); } ctx.lineWidth = 1; }
  else if (ch === 'B') { ctx.fillStyle = '#8a6845';
    for (let i = 0; i < 4; i++) ctx.fillRect(3, 6 + i * 11, 44, 7);
    ctx.fillStyle = '#6e5236'; ctx.fillRect(3, 2, 44, 4); ctx.fillRect(3, 44, 44, 4); }
  else if (ch === 'S') { ctx.fillStyle = '#f4ead0'; ctx.fillRect(20, 14, 10, 26);
    ctx.fillStyle = '#c9a84c'; ctx.beginPath(); ctx.moveTo(14, 15); ctx.lineTo(25, 4); ctx.lineTo(36, 15); ctx.fill();
    ctx.font = '15px serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#8a6d1f'; ctx.fillText('✦', 25, 32); }
  else if (ch === 'V') { ctx.fillStyle = '#e8dcc0'; ctx.fillRect(13, 24, 24, 17);
    ctx.fillStyle = '#a04a38'; ctx.beginPath(); ctx.moveTo(9, 25); ctx.lineTo(25, 11); ctx.lineTo(41, 25); ctx.fill();
    ctx.fillStyle = '#5a4030'; ctx.fillRect(21, 31, 8, 10); }
  else if (ch === 'C') { ctx.fillStyle = '#8d887d'; ctx.fillRect(9, 16, 32, 26);
    for (let i = 0; i < 4; i++) ctx.fillRect(9 + i * 9, 10, 6, 8);
    ctx.fillStyle = '#4a463e'; ctx.fillRect(20, 28, 10, 14);
    ctx.fillStyle = '#b03a2e'; ctx.beginPath(); ctx.moveTo(25, 2); ctx.lineTo(36, 6); ctx.lineTo(25, 10); ctx.fill(); }
  else if (ch === 'L') { ctx.fillStyle = `rgba(255,${140 + Math.sin(animT * 5 + x * 2 + y) * 50},40,.85)`;
    ctx.beginPath(); ctx.ellipse(25, 26, 15, 8, .4, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(60,30,20,.7)'; ctx.beginPath(); ctx.ellipse(14, 14, 8, 4, -.3, 0, 7); ctx.fill(); }
  else if (ch === 'R') { ctx.fillStyle = 'rgba(120,95,60,.5)';
    ctx.fillRect(0, 20, 50, 3); ctx.fillRect(0, 28, 50, 3); }
  else if (ch === 'N') { ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = 0; i < 4; i++) ctx.fillRect(6 + hash2(x + i, y * 7) * 38, 6 + hash2(x * 7, y + i) * 38, 3, 3); }
  ctx.restore();
}
function drawUnit(u) {
  const px = u.x * TILE + 25, py = u.y * TILE + 27;
  const isCur = S.current === u && !S.over;
  if (isCur) { ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(px, py + 14, 19 + Math.sin(animT * 6) * 2, 7, 0, 0, 7); ctx.stroke(); ctx.lineWidth = 1; }
  ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); ctx.ellipse(px, py + 15, 15, 5, 0, 0, 7); ctx.fill();
  // banner / token
  const grad = ctx.createLinearGradient(px, py - 22, px, py + 16);
  grad.addColorStop(0, u.flash > 0 ? '#ffffff' : u.color); grad.addColorStop(1, '#20242c');
  if (u.flash > 0) u.flash -= .06;
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(px, py - 4, u.boss ? 19 : 16, 0, 7); ctx.fill();
  ctx.strokeStyle = u.side === 'player' ? '#ffe27a' : '#ff7a66'; ctx.lineWidth = u.boss ? 3.5 : 2.5; ctx.stroke(); ctx.lineWidth = 1;
  ctx.font = `${u.boss ? 24 : 20}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff8e6'; ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 3;
  ctx.fillText(u.icon, px, py - 3); ctx.shadowBlur = 0; ctx.textBaseline = 'alphabetic';
  if (u.boss) { ctx.font = '13px serif'; ctx.fillText('👑', px, py - 26); }
  // status pips
  let pip = '';
  if (u.status.poison) pip += '☠'; if (u.status.burn) pip += '♨';
  if (u.status.stun) pip += '❄'; if (u.shield > 0) pip += '🛡';
  if (pip) { ctx.font = '11px serif'; ctx.fillText(pip, px + 14, py - 16); }
  // hp bar
  const w = 38, frac = Math.max(0, u.hp / u.maxhp);
  ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(px - w / 2 - 1, py + 13, w + 2, 7);
  ctx.fillStyle = frac > .5 ? '#58c95e' : frac > .25 ? '#e8b83a' : '#e0483a';
  ctx.fillRect(px - w / 2, py + 14, w * frac, 5);
  ctx.font = 'bold 9px system-ui'; ctx.fillStyle = '#fff';
  ctx.fillText(`${u.hp}/${u.maxhp}`, px, py + 20);
}

// ---------- DOM panels ----------
function unitCard(u, title) {
  if (!u) return `<div class="card dim">${title}</div>`;
  const ab = u.ability ? `<div class="ab">✦ <b>${u.ability.name}</b>${u.cd ? ` <span class="cd">cooldown ${u.cd}</span>` : ''}<br><small>${u.ability.desc}</small></div>` : '';
  const st = [u.status.poison && '☠ poisoned', u.status.burn && '♨ burning', u.status.stun && '❄ frozen',
              u.shield > 0 && `🛡 shield ${u.shield}`, u.status.rally && '⚔ rallied'].filter(Boolean).join(' · ');
  return `<div class="card">
    <div class="uhead"><span class="token" style="background:${u.color}">${u.icon}</span>
      <div><b>${u.name}</b><br><small>${u.clsName} · ${u.side === 'player' ? 'Company of the Nine Banners' : 'Enemy force'}</small></div></div>
    <div class="hpbar"><i style="width:${u.hp / u.maxhp * 100}%"></i><span>${u.hp} / ${u.maxhp} HP</span></div>
    <div class="stats">
      <span>⚔ ATK <b>${u.atk}</b></span><span>🛡 DEF <b>${u.def}</b></span>
      <span>👢 MOV <b>${u.mov}</b></span><span>🎯 RNG <b>${u.rng[0]}–${u.rng[1]}</b></span>
      <span>⚡ SPD <b>${u.spd}</b></span><span>🌍 <b>${terr(u.x, u.y).name}</b></span>
    </div>${st ? `<div class="status">${st}</div>` : ''}${ab}</div>`;
}
function refresh() {
  if (!S) return;
  $('missionName').textContent = S.mission.name;
  $('objective').innerHTML = `🎯 ${S.mission.objective}<br>Round <b>${S.round}</b>${S.mission.rounds ? ' / ' + S.mission.rounds : ''} · Kills <b>${S.kills}</b> · Fallen <b>${S.losses}</b> · Par ${S.mission.par} rounds`;
  // initiative strip
  $('initiative').innerHTML = S.queue.map((u, i) =>
    `<span class="init ${u.side} ${i === S.qi ? 'now' : ''} ${!u.alive ? 'dead' : ''} ${i < S.qi ? 'done' : ''}"
      title="${u.name} — ${u.clsName}, SPD ${u.spd}">${u.icon}<small>${u.spd}</small></span>`).join('<span class="arrow">›</span>');
  const u = S.current;
  $('turnBanner').innerHTML = S.over ? (S.win ? '🏆 VICTORY' : '☠ DEFEAT')
    : u ? `${u.side === 'player' ? '🟢 Your activation' : '🔴 Enemy activation'}: <b>${u.name}</b> (${u.clsName})` : '';
  $('currentCard').innerHTML = unitCard(u, '—');
  const hov = hover ? unitAt(hover.x, hover.y) : null;
  const focus = S.forecast?.def || (hov && hov !== u ? hov : null);
  $('focusCard').innerHTML = focus ? unitCard(focus, '') :
    `<div class="card dim">Hover a unit to inspect it.<br><small>Blue tiles = movement · red = attackable · violet = ability target.<br>Forest/mountain/fort grant DEF; high ground extends ranged fire.</small></div>`;
  // forecast
  const f = S.forecast;
  $('forecast').innerHTML = f ? `<div class="card forecast">
      <b>⚔ Forecast: ${f.att.name} → ${f.def.name}</b>
      <div class="frow"><span>Damage</span><b>${f.dmg} <small>(±)</small></b></div>
      <div class="frow"><span>Hit</span><b>${f.hit}%</b></div>
      <div class="frow"><span>Critical</span><b>${f.crit}% ×1.5</b></div>
      <div class="frow"><span>${f.def.name} HP</span><b>${f.def.hp} → ${Math.max(0, f.def.hp - f.dmg)}${f.def.hp - f.dmg <= 0 ? ' 💀' : ''}</b></div>
      <div class="frow"><span>Counter</span><b>${f.counter ? `${f.counter.dmg} dmg · ${f.counter.hit}%` : 'none'}</b></div>
      <button id="btnAttack" class="primary">⚔ Attack!</button>
      <button id="btnCancel">Cancel</button></div>` : '';
  if (f) { $('btnAttack').onclick = doAttack; $('btnCancel').onclick = () => { S.forecast = null; refresh(); }; }
  // action buttons
  const mine = u && u.side === 'player' && !S.over && !S.busy;
  $('btnAbility').disabled = !(mine && u.ability && u.cd === 0 && !u.acted);
  $('btnAbility').textContent = u?.ability ? `✦ ${u.ability.name}${u.cd ? ` (${u.cd})` : ''} [Q]` : '✦ No ability';
  $('btnAbility').classList.toggle('active', !!S.abilityMode);
  $('btnWait').disabled = !mine;
  $('log').innerHTML = S.log.map(l => `<div>${l}</div>`).join('');
  // party roster mini
  $('roster').innerHTML = alive('player').concat(S.units.filter(x => x.side === 'player' && !x.alive))
    .map(p => `<div class="rrow ${p.alive ? '' : 'dead'} ${p === u ? 'now' : ''}"><span class="token sm" style="background:${p.color}">${p.icon}</span> ${p.name} <small>${p.clsName}</small><b>${p.alive ? p.hp + ' HP' : 'fallen'}</b></div>`).join('');
  $('foesLeft').textContent = `Enemies remaining: ${alive('enemy').length}`;
}

function showEnd() {
  const m = S.mission;
  $('endOverlay').style.display = 'flex';
  $('endTitle').textContent = S.win ? '🏆 VICTORY' : '☠ DEFEAT';
  $('endBody').innerHTML = `${S.why}<br><br>
    <div class="scoreGrid">
      <span>Score</span><b>${S.score}</b><span>Rank</span><b class="rank">${S.rank}</b>
      <span>Rounds</span><b>${S.round} (par ${m.par})</b><span>Kills</span><b>${S.kills}</b>
      <span>Survivors</span><b>${alive('player').length} / ${S.units.filter(x => x.side === 'player').length}</b>
      <span>Best score</span><b>${campaign.scores[m.id] || S.score}</b>
    </div>
    ${S.win && S.idx + 1 < MISSIONS.length ? '<p>🔓 Next mission unlocked in the campaign.</p>' : ''}
    ${S.win && S.idx + 1 === MISSIONS.length ? '<p>👑 The Nine Banners fly over a free Emberfall. Campaign complete!</p>' : ''}`;
  $('btnNext').style.display = S.win && S.idx + 1 < MISSIONS.length ? '' : 'none';
  refresh();
}

// ---------- menu / campaign ----------
function renderMenu() {
  screen = 'menu';
  $('battle').style.display = 'none'; $('menu').style.display = 'block';
  $('endOverlay').style.display = 'none';
  $('missions').innerHTML = MISSIONS.map((m, i) => {
    const locked = i + 1 > campaign.unlocked;
    return `<button class="mission" data-i="${i}" ${locked ? 'disabled' : ''}>
      <b>${locked ? '🔒 ' : ''}${m.name}</b>
      <small>${m.objective}</small>
      <small>${m.party.length} heroes vs ${m.foes.length} enemies · par ${m.par} rounds
      ${campaign.scores[m.id] ? ` · best <b>${campaign.scores[m.id]}</b>` : ''}</small></button>`;
  }).join('');
  document.querySelectorAll('.mission').forEach(b => b.onclick = () => startMission(+b.dataset.i));
  $('catalogue').innerHTML =
    `<div><h3>⚔ Eight hero classes</h3>${Object.values(CLASSES).map(c =>
      `<div class="cat"><span class="token sm" style="background:${c.color}">${c.icon}</span><b>${c.name}</b>
       <small>HP ${c.hp} · ATK ${c.atk} · DEF ${c.def} · MOV ${c.mov} · RNG ${c.rng[0]}–${c.rng[1]} · SPD ${c.spd}</small>
       <small>✦ ${c.ability.name}: ${c.ability.desc}</small></div>`).join('')}</div>
     <div><h3>☠ Ten enemy kinds</h3>${Object.values(ENEMIES).map(c =>
      `<div class="cat"><span class="token sm" style="background:${c.color}">${c.icon}</span><b>${c.name}</b>
       <small>HP ${c.hp} · ATK ${c.atk} · DEF ${c.def} · MOV ${c.mov} · RNG ${c.rng[0]}–${c.rng[1]} · SPD ${c.spd}</small>
       ${c.ability ? `<small>✦ ${c.ability.name}: ${c.ability.desc}</small>` : ''}</div>`).join('')}
       <h3>🌍 Terrain</h3>${Object.values(TERRAIN).map(t =>
      `<div class="cat"><span class="swatch" style="background:${t.color}"></span><b>${t.name}</b><small>${t.desc}</small></div>`).join('')}</div>`;
}

// ---------- wiring ----------
canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  hover = { x: Math.floor((e.clientX - r.left) / TILE), y: Math.floor((e.clientY - r.top) / TILE) };
  if (hover.x < 0 || hover.y < 0 || hover.x >= W || hover.y >= H) hover = null;
  if (S && screen === 'battle') refresh();
});
canvas.addEventListener('click', e => {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / TILE), y = Math.floor((e.clientY - r.top) / TILE);
  if (x >= 0 && y >= 0 && x < W && y < H) playerClick(x, y);
});
$('btnWait').onclick = waitTurn;
$('btnAbility').onclick = toggleAbility;
$('btnMenu').onclick = renderMenu;
$('btnHelp').onclick = () => { $('help').style.display = $('help').style.display === 'flex' ? 'none' : 'flex'; };
$('btnCloseHelp').onclick = () => $('help').style.display = 'none';
$('btnMute').onclick = () => { setMuted(!isMuted()); $('btnMute').textContent = isMuted() ? '🔇 Sound off [M]' : '🔊 Sound on [M]'; };
$('btnRetry').onclick = () => { $('endOverlay').style.display = 'none'; startMission(S.idx); };
$('btnNext').onclick = () => { $('endOverlay').style.display = 'none'; startMission(S.idx + 1); };
$('btnEndMenu').onclick = renderMenu;
document.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'h') { $('btnHelp').onclick(); return; }
  if (k === 'm') { $('btnMute').onclick(); return; }
  if (screen !== 'battle' || !S) return;
  if (k === 'arrowleft') cursor.x = Math.max(0, cursor.x - 1);
  else if (k === 'arrowright') cursor.x = Math.min(W - 1, cursor.x + 1);
  else if (k === 'arrowup') cursor.y = Math.max(0, cursor.y - 1);
  else if (k === 'arrowdown') cursor.y = Math.min(H - 1, cursor.y + 1);
  else if (k === 'enter') { playerClick(cursor.x, cursor.y); return; }
  else if (k === ' ' || k === 'w') { e.preventDefault(); waitTurn(); return; }
  else if (k === 'q') { toggleAbility(); return; }
  else if (k === 'escape') { S.forecast = null; S.abilityMode = false; updateTargets(); }
  else if (k === 'tab') { e.preventDefault();
    const foes = S.targets; if (foes.length) { const t = foes[(foes.findIndex(f => f.x === cursor.x && f.y === cursor.y) + 1) % foes.length];
      cursor = { x: t.x, y: t.y }; hover = cursor; } }
  else return;
  hover = { ...cursor }; refresh();
});

// ---------- screenshot scenes (deterministic, real game state) ----------
const q = new URLSearchParams(location.search);
function shotSetup(n) {
  if (n === 4) { // campaign menu with catalogue
    campaign.unlocked = 4; campaign.scores = { 1: 2140, 2: 1680, 3: 1420 };
    renderMenu(); return;
  }
  const missionIdx = [0, 1, 2][n - 1];
  startMission(missionIdx, { seed: 424242, setup() {
    S.shotMode = true;
    // fast-forward to a lively mid-battle: wound some units, set round 3
    S.round = 2;
    S.units.forEach((u, i) => { if (i % 3 === 0) u.hp = Math.max(4, u.hp - 9); if (i % 5 === 2) u.hp = Math.max(3, u.hp - 14); });
    // pick a player unit as current with enemies in/near range
    const heroes = alive('player');
    let cur = heroes[1] || heroes[0]; // archer-ish
    if (n === 2) cur = heroes.find(h => h.key === 'pyro') || heroes[2];
    if (n === 3) cur = heroes.find(h => h.key === 'knight') || heroes[0];
    // teleport current near the action for a readable scene
    const foe = alive('enemy')[2] || alive('enemy')[0];
    if (n === 1) { cur.x = Math.max(0, foe.x - 3); cur.y = foe.y; }
    if (n === 2) { cur.x = Math.max(0, foe.x - 2); cur.y = foe.y; }
    if (n === 3) { cur.x = Math.max(0, foe.x - 4); cur.y = Math.min(H - 1, foe.y + 3); }
    S.queue = S.units.filter(x => x.alive).sort((a, b) => b.spd - a.spd);
    S.qi = S.queue.indexOf(cur); S.current = cur;
    cur.moved = false; cur.acted = false; cur.cd = 0;
    cursor = { x: cur.x, y: cur.y }; hover = { x: foe.x, y: foe.y };
    computeReach(cur); updateTargets();
    if (n === 2) { S.abilityMode = true; updateTargets(); }
    if (n === 1 && S.targets.length) S.forecast = forecastCalc(cur, S.targets[0]);
    S.log = [`⚔ Round 2 — ${cur.name} to act.`, 'The lines have clashed; terrain and forecasts decide it now.', S.mission.objective];
    refresh();
  }});
}
if (q.get('shot')) shotSetup(+q.get('shot'));
else renderMenu();
draw();
