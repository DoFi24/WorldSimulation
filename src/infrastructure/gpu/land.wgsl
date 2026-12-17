fn reposeOf(c: Cell) -> f32 {
  let gravel = max(0.0, 1.0 - c.comp.x - c.comp.y - c.comp.z - c.comp.w);
  var repose = c.comp.x * 0.62 + c.comp.y * 1.0 + c.comp.z * 0.85 + c.comp.w * 0.55 + gravel * 0.78;
  repose += max(c.life.x * 0.25, c.life.y * 0.6);
  repose *= 1.0 - 0.75 * params.time.z;
  if (c.fluid.x > 0.2) {
    repose *= 0.75;
  }
  if (c.climate.y > 0.92 && c.chem.z > waterCapacity(c) * 0.85) {
    repose *= 0.78;
  }
  return repose;
}

fn bareHeight(c: Cell) -> f32 {
  return c.ground.x + c.ground.y;
}

fn slideFrom(donor: Cell, taker: Cell) -> f32 {
  var repose = reposeOf(donor);
  if (taker.fluid.x > 0.3 && taker.flux.x + taker.flux.y + taker.flux.z + taker.flux.w > 3.0) {
    repose *= 0.45;
  }
  let drop = bareHeight(donor) - bareHeight(taker) - repose * cellMeters();
  if (drop <= 0.0) {
    return 0.0;
  }
  return min(donor.ground.y * 0.2, drop * 0.12);
}

fn snowFrom(donor: Cell, taker: Cell) -> f32 {
  let high = bareHeight(donor) + donor.ground.z;
  let low = bareHeight(taker) + taker.ground.z;
  let drop = high - low - (1.1 - 0.5 * params.time.z) * cellMeters();
  if (drop <= 0.0) {
    return 0.0;
  }
  return min(donor.ground.z * 0.2, drop * 0.15);
}

fn loosenable(c: Cell) -> f32 {
  if (c.fluid.x > 0.01 || c.ground.z > 0.01) {
    return 0.0;
  }
  return (c.comp.x + c.comp.w) * (1.0 - c.climate.y) * (1.0 - max(c.life.x, c.life.y));
}

fn driftFrom(c: Cell, wind: vec2f) -> f32 {
  return min(c.ground.y, max(0.0, length(wind) - 0.25) * loosenable(c) * 0.024 * params.time.y * params.time.x);
}

fn windShare(i: i32, wind: vec2f) -> f32 {
  let total = abs(wind.x) + abs(wind.y);
  if (total < 0.0001) {
    return 0.0;
  }
  let direction = vec2f(neighbor(i));
  return max(0.0, dot(direction, wind)) / total;
}

@compute @workgroup_size(8, 8)
fn slide(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (!inside(p)) {
    return;
  }
  let at = indexOf(p);
  let own = src[at];
  var c = own;
  var lost = 0.0;
  var gained = 0.0;
  var mixed = vec4f(0.0);
  var snow = 0.0;
  var ownWind = vec2f(0.0);
  if (loosenable(own) > 0.05) {
    ownWind = windAt(p);
  }
  let drift = driftFrom(own, ownWind);
  for (var i = 0; i < 4; i++) {
    let q = p + neighbor(i);
    if (!inside(q)) {
      continue;
    }
    let other = src[indexOf(q)];
    lost += slideFrom(own, other);
    let received = slideFrom(other, own);
    gained += received;
    mixed += other.comp * received;
    snow += snowFrom(other, own) - snowFrom(own, other);
    lost += drift * windShare(i, ownWind);
    var blown = 0.0;
    if (loosenable(other) > 0.05) {
      let theirWind = windAt(q);
      blown = driftFrom(other, theirWind) * windShare(opposite(i), theirWind);
    }
    gained += blown;
    mixed += other.comp * blown;
  }
  let kept = max(0.0, own.ground.y - lost);
  if (gained > 0.00001) {
    let top = min(kept, 0.6);
    c.comp = normalizeComp((own.comp * top + mixed) / (top + gained));
  }
  c.ground.y = kept + gained;
  c.ground.z = max(0.0, own.ground.z + snow);
  let steep = bareHeight(own) - min(min(bareHeight(src[indexOf(p + vec2i(-1, 0))]), bareHeight(src[indexOf(p + vec2i(1, 0))])), min(bareHeight(src[indexOf(p + vec2i(0, -1))]), bareHeight(src[indexOf(p + vec2i(0, 1))])));
  let crumble = (3.4 - 2.2 * params.time.z) * cellMeters();
  if (steep > crumble && c.ground.x > 0.0) {
    let broken = min(c.ground.x, (steep - crumble) * 0.03);
    c.ground.x -= broken;
    c.ground.y += broken;
  }
  dst[at] = c;
}

fn lavaFrom(donor: Cell, taker: Cell) -> f32 {
  if (donor.fluid.y <= 0.001) {
    return 0.0;
  }
  let heat = donor.fluid.w;
  let drop = solid(donor) - solid(taker) - (0.015 + (1.0 - heat) * (1.0 - heat) * 0.9);
  if (drop <= 0.0) {
    return 0.0;
  }
  return min(donor.fluid.y * 0.24, drop * (0.05 + 0.3 * heat * heat));
}

@compute @workgroup_size(8, 8)
fn lavaFlow(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (!inside(p)) {
    return;
  }
  let at = indexOf(p);
  let own = src[at];
  var c = own;
  let dt = params.time.y;
  var out = 0.0;
  var incoming = 0.0;
  var heatIn = 0.0;
  for (var i = 0; i < 4; i++) {
    let q = p + neighbor(i);
    if (!inside(q)) {
      continue;
    }
    let other = src[indexOf(q)];
    out += lavaFrom(own, other);
    let flow = lavaFrom(other, own);
    incoming += flow;
    heatIn += flow * other.fluid.w;
  }
  let kept = max(0.0, own.fluid.y - out);
  var lava = kept + incoming;
  var heat = own.fluid.w;
  if (lava > 0.0001) {
    heat = (own.fluid.w * kept + heatIn) / max(kept + incoming, 0.0001);
  }
  if (own.climate.w < 0.0) {
    lava += -own.climate.w * dt;
    heat = 1.0;
  }
  if (lava > 0.0001) {
    heat = max(0.0, heat - dt * (0.004 + 0.012 / (1.0 + lava * 2.0)) - dt * 2.0 * min(c.fluid.x, 1.0));
    var rate = 0.0;
    if (heat < 0.14) {
      rate = 0.5;
    }
    if (c.fluid.x > 0.05) {
      rate = 3.0;
    }
    let frozen = min(lava, rate * dt);
    lava -= frozen;
    c.ground.x += frozen;
    c.fluid.x = max(0.0, c.fluid.x - frozen * 0.7);
    if (lava > 0.03) {
      c.fluid.x += c.ground.z * 0.4 + c.ground.w * 0.7;
      c.ground.z = 0.0;
      c.ground.w = 0.0;
      c.life.x = 0.0;
      c.life.y = 0.0;
    }
    if (lava < 0.01 && own.climate.w >= 0.0) {
      c.ground.x += lava;
      lava = 0.0;
    }
  }
  c.fluid.y = lava;
  c.fluid.w = heat;
  dst[at] = c;
}
