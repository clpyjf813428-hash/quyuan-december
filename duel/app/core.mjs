// Local duel v1. Distances are metres. All internal deadlines are 60 Hz tick numbers.
const HZ = 60
const END = 105 * HZ
const BODY = 0.48
const DASH_TICKS = 12
const DASH_SPEED = 18
const IF_TICKS = 11
const FIELD_TICKS = 5 * HZ
const FIELD_RADIUS = 8.5
const INPUTS = ['attack', 'dash', 'blue', 'red', 'purple', 'domain']
const KEYS = [...INPUTS, 'slash']
const BORROWABLE = ['blue', 'red', 'purple']
// Fixed point keeps 13/240 energy per tick and its 20% interest exact.
const UNITS = 1200
const REGEN = 3.25 * UNITS / HZ
const RETRY_TICKS = 3 * HZ
const { hypot, max, min, abs, atan2, sin, cos, sqrt } = Math
const clamp = (n, lo, hi) => min(hi, max(lo, n))
const finite = n => Number.isFinite(n) ? n : 0
const distance = (a, b) => hypot(a.x - b.x, a.z - b.z)

// cd, wind, lock and life include the first frame. life is the total FX lifetime.
const MELEE = [
  { cd: 27, wind: 9, lock: 21, life: 23, damage: 1, push: .28, stun: 10 },
  { cd: 30, wind: 9, lock: 23, life: 24, damage: 1, push: .32, stun: 11 },
  { cd: 54, wind: 12, lock: 33, life: 32, damage: 2, push: 2.1, stun: 17 }
].map(s => ({ ...s, cost: 0, radius: 2.35 }))
const SKILLS = {
  dash:   { cost: 7,  cd: 135,  wind: 0,  lock: DASH_TICKS, life: 20, radius: BODY },
  blue:   { cost: 16, cd: 360,  wind: 21, lock: 34, life: 63, radius: 2.8, range: 9.5, damage: 3, push: -4, stun: 24 },
  red:    { cost: 20, cd: 480,  wind: 15, lock: 32, life: 44, radius: 5.2, damage: 4, push: 4, stun: 18 },
  purple: { cost: 38, cd: 960,  wind: 51, lock: 74, life: 93, radius: 1.45, range: 28, damage: 10, push: 2.7, stun: 22 },
  domain: { cost: 45, cd: 1800, wind: 36, lock: 51, life: 36 + FIELD_TICKS, radius: FIELD_RADIUS },
  slash:  { cost: 12, cd: 240,  wind: 45, lock: 65, life: 67, radius: 1.15, range: 17.5, damage: 3, push: .85, stun: 11 }
}

function fighter(id, z) {
  return {
    id, x: 0, z, yaw: z < 0 ? 0 : Math.PI, hp: 100, charge: 80 * UNITS,
    ready: Object.fromEntries(KEYS.map(k => [k, 0])),
    action: 'idle', move: 'idle', lock: 0, stun: 0, safe: 0, counter: 0,
    dx: 0, dz: 0, pushX: 0, pushZ: 0, pushLeft: 0,
    chain: 0, chainEnd: 0, pending: null, field: null
  }
}

function movement(x, z) {
  const mag = max(1, hypot(x, z))
  return { x: x / mag, z: z / mag }
}

function constrain(a, limit) {
  const len = hypot(a.x, a.z)
  if (len > limit) {
    a.x *= limit / len
    a.z *= limit / len
  }
}

// Keep a diameter between centres even when both bodies press against the rim.
// In the contact frame the centres lie at (u ± BODY, v) inside the same disc.
function separate(a, b, limit) {
  constrain(a, limit)
  constrain(b, limit)
  const d = distance(a, b)
  if (d >= BODY * 2) return
  const nx = d > 1e-9 ? (b.x - a.x) / d : sin(a.yaw)
  const nz = d > 1e-9 ? (b.z - a.z) / d : cos(a.yaw)
  const mx = (a.x + b.x) / 2
  const mz = (a.z + b.z) / 2
  const vmax = sqrt(max(0, limit * limit - BODY * BODY))
  const v = clamp(mz * nx - mx * nz, -vmax, vmax)
  const umax = max(0, sqrt(max(0, limit * limit - v * v)) - BODY)
  const u = clamp(mx * nx + mz * nz, -umax, umax)
  a.x = (u - BODY) * nx - v * nz
  a.z = (u - BODY) * nz + v * nx
  b.x = (u + BODY) * nx - v * nz
  b.z = (u + BODY) * nz + v * nx
}

function covers(e, target) {
  if (e.type === 'blue') return hypot(e.tx - target.x, e.tz - target.z) <= e.radius
  if (e.type === 'attack') {
    const d = distance(e, target)
    if (d > e.radius) return false
    const fx = e.tx - e.x, fz = e.tz - e.z
    const flen = hypot(fx, fz)
    if (flen < 1e-8 || d < 1e-8) return true
    const cosAngle = ((target.x - e.x) * fx + (target.z - e.z) * fz) / (d * flen)
    return cosAngle >= 0.45
  }
  if (e.type !== 'purple' && e.type !== 'slash') return distance(e, target) <= e.radius
  const dx = e.tx - e.x, dz = e.tz - e.z
  const len2 = dx * dx + dz * dz
  if (len2 < 1e-8) return false
  const proj = (target.x - e.x) * dx + (target.z - e.z) * dz
  if (proj < 0) return false
  const t = min(1, proj / len2)
  return hypot(e.x + dx * t - target.x, e.z + dz * t - target.z) <= e.radius
}

function animation(a, tick) {
  if (a.hp === 0) return 'down'
  if (a.pending || tick < a.safe) return a.action
  if (tick < a.stun) return 'hit'
  return tick < a.lock ? a.action : a.move
}

function view(a, tick) {
  const cooldowns = {}
  for (const k of KEYS) cooldowns[k] = max(0, a.ready[k] - tick) / HZ
  return { x: a.x, z: a.z, yaw: a.yaw, hp: a.hp, energy: a.charge / UNITS,
    action: animation(a, tick), cooldowns }
}

function advance(a, input, target, tick) {
  a.move = 'idle'
  if (tick < a.lock && a.action === 'dash') {
    a.x += a.dx
    a.z += a.dz
  } else if (tick >= max(a.lock, a.stun)) {
    const magnitude = hypot(input.x, input.z)
    if (magnitude > .001) {
      const slow = target.field && covers(target.field, a)
      const speed = (a.id === 'player' ? 5.2 : 4.35) * (slow ? .48 : 1) / HZ
      a.x += input.x * speed
      a.z += input.z * speed
      a.move = magnitude > .65 && !slow ? 'run' : 'walk'
    }
  }
  if (a.pushLeft > 0) {
    a.x += a.pushX
    a.z += a.pushZ
    a.pushLeft--
  }
}

function impulse(a, from, amount, frames) {
  const d = distance(a, from)
  if (d < 1e-8) return
  // A pull stops short of the caster and never reverses direction in a clinch.
  const size = amount < 0 ? min(0, max(1.4 - d, amount)) : amount
  a.pushX = (a.x - from.x) * size / (d * frames)
  a.pushZ = (a.z - from.z) * size / (d * frames)
  a.pushLeft = frames
}

export function createDuel({ seed = 1, radius = 14 } = {}) {
  const limit = max(1, Number.isFinite(radius) ? radius : 14) - BODY
  let tick, fraction, rng, player, bot, brain, events, winner, queued
  let loanRng, debt, retryUntil
  const held = new Set()

  function random() {
    rng = (Math.imul(1664525, rng) + 1013904223) >>> 0
    return rng / 4294967296
  }

  // SplitMix32 on a separate stream, advanced only on an eligible shortfall.
  function loanApproved() {
    loanRng = (loanRng + 0x9e3779b9) >>> 0
    let x = Math.imul(loanRng ^ (loanRng >>> 16), 0x21f0aaad)
    x = Math.imul(x ^ (x >>> 15), 0x735a2d97)
    return ((x ^ (x >>> 15)) >>> 0) < 0x40000000
  }

  function reset() {
    tick = fraction = 0
    rng = finite(seed) >>> 0
    loanRng = rng
    debt = retryUntil = 0
    held.clear()
    const spawn = min(4.2, limit)
    player = fighter('player', -spawn)
    bot = fighter('bot', spawn)
    events = []
    queued = []
    winner = null
    brain = newBrain(random)
    return getState()
  }

  function getState() {
    return {
      time: tick / HZ, remaining: (END - tick) / HZ,
      phase: winner ? 'over' : 'fight', winner,
      player: view(player, tick), bot: view(bot, tick),
      loan: { debt: debt / UNITS, retry: max(0, retryUntil - tick) / HZ },
      events: events.map(e => ({ ...e }))
    }
  }

  function emit(type, source, from, to, radius, life, wind, strong) {
    const e = { type, source, x: from.x, z: from.z, tx: to.x, tz: to.z,
      radius, duration: life / HZ, delay: wind / HZ, strong }
    events.push(e)
    return e
  }

  function loanEvent(type) {
    return emit(type, 'player', player, player, BODY, 48, 0, false)
  }

  function gain(a, units) {
    if (a === player && debt > 0) {
      const paid = min(debt, units)
      debt -= paid
      units -= paid
      if (debt === 0) loanEvent('loanPaid')
    }
    a.charge = min(100 * UNITS, a.charge + units)
  }

  function spend(a, type, cost) {
    const gap = cost * UNITS - a.charge
    if (gap <= 0) {
      a.charge -= cost * UNITS
      return true
    }
    if (a !== player || !BORROWABLE.includes(type) || debt > 0 || tick < retryUntil) return false
    if (!loanApproved()) {
      retryUntil = tick + RETRY_TICKS
      loanEvent('loanMiss')
      return false
    }
    // Existing charge plus the exact shortfall pays the cast in one operation.
    a.charge = 0
    debt = Math.round(gap * 6 / 5)
    const event = loanEvent('loan')
    event.amount = gap / UNITS
    event.debt = debt / UNITS
    return true
  }

  function cast(a, target, type, direction) {
    if (tick < max(a.lock, a.stun, a.ready[type])) return false
    const melee = type === 'attack'
    const index = melee && tick <= a.chainEnd ? a.chain : 0
    const skill = melee ? MELEE[index] : SKILLS[type]
    if (!spend(a, type, skill.cost)) return false
    a.ready[type] = tick + skill.cd
    a.lock = tick + skill.lock
    a.action = type
    a.chain = 0
    const perfect = melee && tick < a.counter
    const strong = perfect || index === 2 || type === 'purple' || type === 'domain' || type === 'red'
    let to = a
    if (type === 'dash') {
      const len = hypot(direction.x, direction.z)
      const ux = len > .001 ? direction.x / len : sin(a.yaw)
      const uz = len > .001 ? direction.z / len : cos(a.yaw)
      a.dx = ux * DASH_SPEED / HZ
      a.dz = uz * DASH_SPEED / HZ
      a.safe = tick + IF_TICKS
      to = { x: a.x + a.dx * DASH_TICKS, z: a.z + a.dz * DASH_TICKS }
      constrain(to, limit)
    } else if (type !== 'domain' && type !== 'red') {
      const reach = melee ? min(distance(a, target), skill.radius)
        : type === 'blue' ? min(distance(a, target), skill.range) : skill.range
      const angle = type === 'slash' ? atan2(direction.x, direction.z) : a.yaw
      to = { x: a.x + sin(angle) * reach, z: a.z + cos(angle) * reach }
    }
    const event = emit(type, a.id, a, to, skill.radius, skill.life, skill.wind, strong)
    if (type !== 'dash') {
      a.pending = { event, skill, index, perfect, due: tick + skill.wind }
      if (perfect) a.counter = 0
    }
    return true
  }

  function activate(a, target, event) {
    const other = target.field
    if (other && distance(other, event) <= other.radius + event.radius) {
      const centre = { x: (event.x + other.x) / 2, z: (event.z + other.z) / 2 }
      a.field = target.field = null
      emit('clash', a.id, centre, centre, FIELD_RADIUS, 63, 0, true)
    } else {
      a.field = { ...event, expires: tick + FIELD_TICKS }
    }
  }

  function resolve(a, target) {
    if (!a.pending || tick < a.pending.due) return
    const { event, skill, index, perfect } = a.pending
    a.pending = null
    if (event.type === 'domain') return activate(a, target, event)
    if (!covers(event, target)) return
    if (tick < target.safe) {
      target.counter = tick + 45
      return
    }
    const boosted = a.field && covers(a.field, target)
    const damage = skill.damage + (perfect ? 2 : 0) + (boosted ? 1 : 0)
    target.hp = max(0, target.hp - damage)
    target.stun = max(target.stun, tick + skill.stun)
    if (event.type === 'attack') {
      a.chain = (index + 1) % MELEE.length
      a.chainEnd = tick + 54
      gain(a, 4 * UNITS)
    }
    impulse(target, event, skill.push, min(14, skill.stun - 1))
    emit(perfect ? 'perfect' : 'hit', a.id, event, target, event.strong ? 1.65 : .85,
      event.strong ? 29 : 18, 0, event.strong)
    if (!target.hp) emit('ko', a.id, event, target, 2.2, 66, 0, true)
  }

  function simulate(input) {
    tick++
    for (const a of [player, bot]) {
      if (a.field && tick >= a.field.expires) a.field = null
      gain(a, REGEN)
    }
    // The CPU receives delayed observations. It never reads the input queue.
    const intent = cpuIntent(brain, tick, bot, player, limit, random)
    for (const { type, direction } of queued) if (cast(player, bot, type, direction)) break
    queued.length = 0
    if (intent.type && cast(bot, player, intent.type, intent)) {
      afterCast(brain, tick, intent.type, random)
    }
    advance(player, input, bot, tick)
    advance(bot, intent, player, tick)
    separate(player, bot, limit)
    player.yaw = atan2(bot.x - player.x, bot.z - player.z)
    bot.yaw = atan2(player.x - bot.x, player.z - bot.z)
    // Both committed strikes resolve, including simultaneous KOs.
    resolve(player, bot)
    resolve(bot, player)
    if (!player.hp || !bot.hp || tick === END) {
      winner = player.hp === bot.hp ? 'draw' : player.hp > bot.hp ? 'player' : 'bot'
    }
  }

  function step(dt, input = {}) {
    events = []
    if (winner || !Number.isFinite(dt) || dt <= 0) return getState()
    const move = movement(finite(input?.moveX), finite(input?.moveZ))
    // Retain the tap's own dash direction across frames shorter than one tick.
    const actions = Array.isArray(input?.actions) ? input.actions : []
    for (const type of actions) {
      if (INPUTS.includes(type) && !held.has(type) && !queued.some(q => q.type === type)) {
        queued.push({ type, direction: move })
      }
    }
    // Reject continuous repeats even across a failed roll, cooldown or stun.
    held.clear()
    for (const type of BORROWABLE) if (actions.includes(type)) held.add(type)
    fraction += min(dt, END / HZ) * HZ
    const count = Math.floor(fraction + 1e-9)
    fraction = max(0, fraction - count)
    for (let i = 0; i < count && !winner; ++i) simulate(move)
    return getState()
  }

  reset()
  return { reset, step, getState }
}

// The CPU sees one sample every 4 ticks with a 200–300 ms delivery delay.
// Lead uses both recent velocity and a longer memory of movement habits.
function newBrain(random) {
  return {
    lag: 12 + Math.floor(random() * 7), samples: [], seen: null,
    vx: 0, vz: 0, habitX: 0, habitZ: 0, pressure: 0,
    side: random() < .5 ? 1 : -1, turn: 75, next: 62,
    retreat: 0, noticed: 0, dodge: null, dangerSince: 0, reflex: null
  }
}

function observe(brain, tick, player) {
  if (tick % 4 === 1) {
    const p = player.pending
    brain.samples.push({
      x: player.x, z: player.z, tick, field: player.field,
      visible: p?.event, due: p?.due
    })
  }
  const p = player.pending
  if (p?.event?.type === 'red' && brain.reflex?.due !== p.due) {
    // Close-range crimson flash triggers a faster visual reflex (9–12 ticks, 150–200 ms)
    // than coarse 4-tick position sampling, without ever reading same-tick input.
    brain.reflex = { event: p.event, due: p.due, ready: tick + 8 + (brain.lag % 4) }
  }
  if (brain.reflex && tick >= brain.reflex.due) brain.reflex = null
  if (brain.samples[0]?.tick + brain.lag <= tick) {
    const old = brain.seen
    const now = brain.seen = brain.samples.shift()
    if (old) {
      const scale = HZ / (now.tick - old.tick)
      const vx = clamp((now.x - old.x) * scale, -5.2, 5.2)
      const vz = clamp((now.z - old.z) * scale, -5.2, 5.2)
      brain.vx += .45 * (vx - brain.vx)
      brain.vz += .45 * (vz - brain.vz)
      brain.habitX += .04 * (vx - brain.habitX)
      brain.habitZ += .04 * (vz - brain.habitZ)
      brain.pressure *= .97
      if (now.visible?.type === 'attack' && old.due !== now.due) {
        brain.pressure = min(1, brain.pressure + .38)
      }
    }
  }
  return brain.seen
}

function afterCast(brain, tick, type, random) {
  if (type === 'attack') {
    const backOff = random() < .32 + brain.pressure * .25
    if (backOff) brain.retreat = tick + 72 + Math.floor(random() * 55)
    brain.next = tick + (backOff ? 88 : 30) + Math.floor(random() * 28)
  } else {
    brain.next = tick + (type === 'slash' ? 100 : 35) + Math.floor(random() * 30)
  }
}

function cpuIntent(brain, tick, bot, player, limit, random) {
  const seen = observe(brain, tick, player)
  if (!seen) return { x: 0, z: 0 }
  if (tick >= brain.turn) {
    brain.turn = tick + 57 + Math.floor(random() * 90)
    if (random() < .72) brain.side *= -1
  }
  const d = distance(bot, seen)
  const nx = (seen.x - bot.x) / max(d, .001), nz = (seen.z - bot.z) / max(d, .001)
  const busy = tick < max(bot.lock, bot.stun)
  const critical = bot.hp <= 38
  if (critical && !brain.dangerSince) brain.dangerSince = tick
  // Preserve enough energy to answer a domain when low on health.
  const reserve = bot.hp <= 54 && bot.ready.domain <= tick ? SKILLS.domain.cost : 0
  const usable = key => !busy && bot.ready[key] <= tick &&
    bot.charge >= (SKILLS[key].cost + (key === 'domain' ? 0 : reserve)) * UNITS
  const flash = brain.reflex && tick >= brain.reflex.ready && tick < brain.reflex.due
    ? brain.reflex : null
  const threat = flash ? flash.event : seen.visible
  const threatDue = flash ? flash.due : seen.due
  const counterField = seen.field || (seen.visible?.type === 'domain' && seen.visible)
  if (critical && usable('domain') &&
      ((counterField && distance(counterField, bot) <= 2 * FIELD_RADIUS) ||
       (bot.hp <= 28 && tick > brain.dangerSince + 84 && d < 6.5))) {
    return { type: 'domain', x: 0, z: 0 }
  }

  // Decide once per telegraph. An occupied bot can be caught in its own recovery.
  if (threat && threatDue !== brain.noticed) {
    brain.noticed = threatDue
    const chance = threat.type === 'purple' ? .57 : threat.type === 'blue' ? .24 :
      threat.type === 'red' ? .19 : 0
    const when = threatDue - (threat.type === 'purple' ? 15 : 5)
    const dashAt = max(tick, when)
    const canDash = bot.ready.dash <= dashAt &&
      bot.charge + (dashAt - tick) * REGEN >= (SKILLS.dash.cost + reserve) * UNITS
    if (threatDue > tick && canDash && covers(threat, bot) && chance && random() < chance) {
      const sign = bot.x * nz - bot.z * nx > 0 ? -1 : 1
      brain.dodge = { when, due: threatDue, x: nz * sign, z: -nx * sign }
    }
  }
  if (brain.dodge && (tick > brain.dodge.due || bot.ready.dash > brain.dodge.due ||
      (tick >= brain.dodge.when && !busy && !usable('dash')))) {
    brain.dodge = null
  }
  if (brain.dodge && tick >= brain.dodge.when && usable('dash')) {
    const { x, z } = brain.dodge
    brain.dodge = null
    return { type: 'dash', x, z }
  }

  if (!busy && !brain.dodge && tick >= brain.next) {
    if (d < 2.16 && tick >= bot.ready.attack) {
      if (brain.pressure > .52 && usable('dash') && random() < .42) {
        return { type: 'dash', x: -nx * .7 + nz * brain.side, z: -nz * .7 - nx * brain.side }
      }
      return { type: 'attack', x: nx, z: nz }
    }
    if (d >= 3.25 && d < SKILLS.slash.range && usable('slash')) {
      const lead = random() < .23 ? .14 : .68 + random() * .38
      const spread = (random() - .5) * (1.1 + d * .08)
      const leadX = lead * (.72 * brain.vx + .28 * brain.habitX)
      const leadZ = lead * (.72 * brain.vz + .28 * brain.habitZ)
      const along = leadX * nx + leadZ * nz
      const clampedAlong = max(along, -d * .45)
      const dx = leadX + (clampedAlong - along) * nx + spread * nz
      const dz = leadZ + (clampedAlong - along) * nz - spread * nx
      let aimX = seen.x + dx - bot.x, aimZ = seen.z + dz - bot.z
      const aimForward = aimX * nx + aimZ * nz
      if (aimForward < d * .4) {
        aimX += (d * .4 - aimForward) * nx
        aimZ += (d * .4 - aimForward) * nz
      }
      return { type: 'slash', x: aimX, z: aimZ }
    }
  }
  const retreat = tick < brain.retreat && d < 5.6
  const forward = retreat ? -.73 : d > 2.2 ? 1 : d > 1.48 ? .54 : 0
  const side = brain.side * (retreat ? .55 : d > 3 ? .25 : .36)
  const edge = hypot(bot.x, bot.z) > limit - 1.25 ? .55 / limit : 0
  return movement(nx * forward + nz * side - bot.x * edge,
    nz * forward - nx * side - bot.z * edge)
}
