const SPRING_MEMORY = 0.0015;

fn groundFlow(donor: Cell, taker: Cell, dt: f32) -> f32 {
  let high = donor.ground.x + donor.ground.y - waterCapacity(donor) + donor.chem.z;
  let low = taker.ground.x + taker.ground.y - waterCapacity(taker) + taker.chem.z;
  if (high <= low) {
    return 0.0;
  }
  return min(donor.chem.z * 0.2, (high - low) * permeability(donor) * min(1.0, dt) * 0.04);
}

@compute @workgroup_size(8, 8)
fn climate(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (!inside(p)) {
    return;
  }
  let at = indexOf(p);
  let own = src[at];
  var c = own;
  let dt = params.water.z;
  let wet = dt * params.water.w;
  let air = airSample(p);
  let height = solid(c);
  let north = solid(src[indexOf(p + vec2i(0, -2))]);
  let south = solid(src[indexOf(p + vec2i(0, 2))]);
  var target_temperature = params.world.w + massShift((vec2f(p) + 0.5) * cellMeters()) - (height - 30.0) * 0.09 + clamp((north - south) * 0.25, -4.0, 4.0) - air.y * 22.0 + (params.sun.x - 0.7) * 16.0 * (1.0 - min(air.y * 3.0, 0.5));
  if (c.fluid.y > 0.05) {
    target_temperature += 300.0 * c.fluid.w;
  }
  target_temperature += 150.0 * c.climate.z;
  let inertia = select(0.35, 0.08, c.fluid.x > 0.3);
  c.climate.x = mix(c.climate.x, target_temperature, min(1.0, dt * inertia));
  let temperature = c.climate.x;
  let warmth = clamp(temperature / 20.0, 0.0, 3.0);
  let fallen = rainAmount(air, wet);
  let lost = evaporation(own, air, wet);
  c.fluid.x -= lost.x;
  c.climate.y -= lost.y * 3.0;
  if (temperature < 0.5) {
    c.ground.z += fallen * 3.0;
  } else {
    c.fluid.x += fallen;
    let melted = min(c.ground.z, wet * 0.006 * temperature);
    c.ground.z -= melted;
    c.fluid.x += melted / 3.0;
    let thawed = min(c.ground.w, wet * 0.004 * temperature);
    c.ground.w -= thawed;
    c.fluid.x += thawed;
  }
  c.ground.z = min(c.ground.z, 12.0);
  if (temperature < -2.0 && c.fluid.x > 0.0) {
    let moving = smoothstep(0.05, 0.6, length(vec2f(c.flux.y - c.flux.x, c.flux.w - c.flux.z)) / (cellMeters() * max(c.fluid.x, 0.08)));
    let liquid = mix(0.05, 0.4, moving);
    let frozen = min(min(max(0.0, c.fluid.x - liquid), wet * 0.003 * -temperature), max(0.0, 2.5 - c.ground.w));
    c.fluid.x -= frozen;
    c.ground.w += frozen;
  }
  let porous = permeability(c);
  let soaked = min(c.fluid.x, min(max(0.0, 1.0 - c.climate.y) / 3.0, wet * 0.0022 * porous));
  c.fluid.x -= soaked;
  c.climate.y += soaked * 3.0;
  if (c.climate.y > 0.55 && c.chem.z < waterCapacity(c)) {
    let percolated = (c.climate.y - 0.55) * min(1.0, wet * 0.012 * porous);
    c.climate.y -= percolated;
    c.chem.z += percolated / 3.0;
  }
  var around = 0.0;
  var salty = 0.0;
  var groundIn = 0.0;
  var groundOut = 0.0;
  for (var i = 0; i < 4; i++) {
    let q = p + neighbor(i);
    let other = src[indexOf(q)];
    around += other.climate.y * 0.25;
    if (other.fluid.x > 0.15) {
      salty = max(salty, other.chem.x);
    }
    if (inside(q)) {
      groundOut += select(groundFlow(own, other, wet), 0.0, own.climate.w > 0.0);
      groundIn += groundFlow(other, own, wet);
    }
  }
  c.chem.z = max(0.0, c.chem.z + groundIn - groundOut);
  if (c.climate.w > 0.0) {
    var catchment = 0.0;
    for (var k = 0; k < 4; k++) {
      catchment += src[indexOf(p + neighbor(k) * 24)].climate.y + src[indexOf(p + neighbor(k) * 48)].climate.y;
    }
    let reserve = waterCapacity(c) * smoothstep(0.1, 0.5, catchment / 8.0);
    c.chem.z += (reserve - c.chem.z) * min(1.0, wet * SPRING_MEMORY);
  }
  c.climate.y += (around - c.climate.y) * min(0.5, wet * 0.15);
  let capacity = waterCapacity(c);
  if (c.climate.y < 0.35 && c.chem.z > capacity * 0.5) {
    let lifted = min(c.chem.z - capacity * 0.5, wet * 0.002);
    c.chem.z -= lifted;
    c.climate.y += lifted * 3.0;
  }
  if (c.chem.z > capacity) {
    let seeped = (c.chem.z - capacity) * min(1.0, wet * 0.3);
    c.chem.z -= seeped;
    c.fluid.x += seeped;
  }
  c.climate.y = clamp(c.climate.y, 0.0, 1.0);
  let sea = params.world.x;
  if (sea > 0.0 && c.fluid.x > 0.15 && height < sea + 6.0) {
    if (height < sea - 1.0) {
      c.chem.x = 1.0;
    } else {
      c.chem.x = max(c.chem.x, salty - 0.04);
    }
  } else {
    c.chem.x = max(0.0, c.chem.x - fallen * 6.0 - dt * 0.0015);
  }
  if (c.fluid.x > 0.05) {
    var weight = 0.0;
    var carried = 0.0;
    for (var i = 0; i < 4; i++) {
      let other = src[indexOf(p + neighbor(i))];
      let flow = other.flux[opposite(i)];
      weight += flow;
      carried += flow * other.chem.w;
    }
    if (weight > 0.05) {
      c.chem.w = mix(c.chem.w, carried / weight, min(0.8, dt * 0.8));
    }
    c.chem.w += c.comp.w * dt * 0.002;
  }
  c.chem.w = clamp(c.chem.w * (1.0 - min(0.5, dt * 0.007)), 0.0, 1.0);
  c.life.w = max(0.0, c.life.w - c.chem.w * dt * 0.004);
  let rotted = c.chem.y * min(1.0, dt * 0.012 * warmth * c.climate.y);
  c.chem.y -= rotted;
  c.life.w = clamp(c.life.w + rotted * 0.6 - select(0.0, params.air.w * dt * 0.02, fallen > 0.0), 0.0, 1.0);
  if (abs(temperature) < 2.0 && c.ground.y < 1.0 && c.ground.z < 0.2) {
    let cracked = min(c.ground.x, dt * 0.003 * params.time.x);
    c.ground.x -= cracked;
    c.ground.y += cracked;
  }
  dst[at] = c;
}

@compute @workgroup_size(8, 8)
fn grow(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (!inside(p)) {
    return;
  }
  let at = indexOf(p);
  var c = src[at];
  let dt = params.water.z;
  let wind = windAt(p);
  var neighborGrass = 0.0;
  var neighborTrees = 0.0;
  var low = solid(c);
  var high = solid(c);
  var kind = c.life.z;
  var strongest = 0.0;
  var climax = -1.0;
  for (var i = 0; i < 4; i++) {
    let reach = 1 + i32(hash(p, 11u + u32(i)) * 3.0);
    let other = src[indexOf(p + neighbor(i) * reach)];
    let near = src[indexOf(p + neighbor(i))];
    let toward = -vec2f(neighbor(i));
    let carried = max(0.15, 1.0 + dot(toward, wind) * 1.8);
    let uphill = clamp(1.0 + (solid(c) - solid(near)) / cellMeters() * 1.5, 0.4, 2.8);
    neighborGrass += near.life.x * 0.25;
    neighborTrees += other.life.y * 0.25 * max(0.2, 1.0 + dot(toward, wind) * 1.2);
    if (other.life.y > 0.3 && other.life.z < 2.5) {
      climax = other.life.z;
    }
    if (other.life.y > strongest) {
      strongest = other.life.y;
      kind = other.life.z;
    }
    low = min(low, solid(near));
    high = max(high, solid(near));
  }
  let slope = (high - low) / (2.0 * cellMeters());
  let temperature = c.climate.x;
  let marsh = c.fluid.x < 0.35 && c.fluid.x >= 0.08;
  let dry = c.fluid.x < 0.08 && c.fluid.y < 0.01 && c.ground.z < 0.15 && c.ground.w < 0.05;
  let rooted = dry && slope < 1.3 && c.ground.y > 0.12;
  let fresh = 1.0 - smoothstep(0.12, 0.5, c.chem.x);
  let warm = smoothstep(-2.0, 9.0, temperature) * (1.0 - smoothstep(36.0, 48.0, temperature));
  let suit = clamp((c.climate.y - 0.08) * 3.0, 0.0, 1.0) * warm * fresh;
  let vigor = (0.35 + c.life.w) * params.gas.x * params.gas.y;
  let dormant = temperature > -14.0 && temperature < 9.0 && c.climate.y > 0.12 && fresh > 0.5;
  var grown = 0.0;
  var died = 0.0;
  if (rooted) {
    let seeded = c.life.x > 0.01 || hash(p, 1u) < dt * (neighborGrass * 1.5 + 0.004);
    if (seeded) {
      let gain = dt * 0.03 * suit * vigor * (1.0 - c.life.y * 0.6);
      c.life.x += gain;
      grown += gain;
    }
    if (suit < 0.2 && !dormant) {
      died += min(c.life.x, dt * 0.012);
      c.life.x -= dt * 0.012;
    }
    if (c.life.y > 0.01) {
      let pioneer = c.life.z > 2.5;
      let gain = dt * select(0.012, 0.028, pioneer) * suit * vigor;
      c.life.y += gain;
      grown += gain;
      if (pioneer && c.life.y > 0.7 && hash(p, 5u) < dt * 0.012) {
        c.life.z = select(climax, treeKindFor(temperature, c.climate.y), climax < 0.0);
      }
      if (suit < 0.12 && !dormant && (c.life.z < 1.5 || c.life.z > 2.5 || fresh < 0.5)) {
        died += min(c.life.y, dt * 0.01);
        c.life.y -= dt * 0.01;
      }
    } else {
      let chance = dt * (neighborTrees * 0.09 + c.life.x * 0.00025) * suit * smoothstep(0.12, 0.4, c.climate.y) * (1.0 - smoothstep(0.35, 0.55, c.comp.x));
      if (hash(p, 2u) < chance) {
        if (strongest < 0.01) {
          kind = treeKindFor(temperature, c.climate.y);
        }
        if (strongest < 0.35 && temperature > 3.0 && temperature < 24.0 && hash(p, 6u) < 0.7) {
          kind = 3.0;
        }
        c.life.z = kind;
        c.life.y = 0.06;
      }
    }
  } else if (marsh && c.ground.y > 0.12) {
    c.life.x += dt * 0.01 * warm * fresh;
    died += min(c.life.y, dt * 0.02);
    c.life.y -= dt * 0.02;
  } else if (!(c.fluid.x < 0.08 && c.fluid.y < 0.01 && (c.ground.z >= 0.15 || c.ground.w >= 0.05))) {
    let speed = select(0.04, 0.4, !dry);
    died += min(c.life.x, dt * speed);
    c.life.x -= dt * speed;
    c.life.y -= dt * speed * 0.25;
  }
  c.life.w -= grown * 0.12;
  c.chem.y = clamp(c.chem.y + died * 0.6 + grown * 0.15, 0.0, 1.0);
  c.life.x = clamp(c.life.x, 0.0, 1.0);
  c.life.y = clamp(c.life.y, 0.0, 1.0);
  c.chem.y = clamp(c.chem.y, 0.0, 1.0);
  let mineral = clamp(c.comp.z * 0.7 + c.comp.w * 0.9 + c.comp.y * 0.3, 0.0, 1.0);
  c.life.w = clamp(c.life.w + (mineral - c.life.w) * min(1.0, dt * 0.012), 0.0, 1.0);
  if (c.comp.w > 0.05 && c.fluid.y < 0.01 && temperature > 2.0) {
    let turned = min(c.comp.w, dt * 0.0025 * params.time.x);
    c.comp = normalizeComp(c.comp + vec4f(0.0, 0.0, turned, -turned));
    c.life.w = min(1.0, c.life.w + turned * 0.6);
  }
  if (c.life.x > 0.5) {
    let formed = dt * 0.0015 * params.time.x;
    c.comp = normalizeComp(c.comp * (1.0 - formed) + vec4f(0.0, 0.0, formed, 0.0));
    let weathered = min(c.ground.x, formed * 0.5);
    c.ground.x -= weathered;
    c.ground.y += weathered;
  }
  dst[at] = c;
}

@compute @workgroup_size(8, 8)
fn burn(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (!inside(p)) {
    return;
  }
  let at = indexOf(p);
  var c = src[at];
  let dt = params.sun.y;
  let iteration = u32(params.sun.z);
  let wind = windAt(p);
  var heat = 0.0;
  var molten = 0.0;
  for (var i = 0; i < 4; i++) {
    let near = src[indexOf(p + neighbor(i))];
    let toward = -vec2f(neighbor(i));
    let carried = max(0.15, 1.0 + dot(toward, wind) * 1.8);
    let uphill = clamp(1.0 + (solid(c) - solid(near)) / cellMeters() * 1.5, 0.4, 2.8);
    heat += near.climate.z * carried * uphill;
    molten = max(molten, near.fluid.y);
  }
  let fuel = c.life.x * 0.4 + c.life.y + c.chem.y * 0.7;
  let rain = airSample(p).w;
  if (c.climate.z > 0.0) {
    c.life.x -= dt * 0.3 * c.climate.z;
    c.life.y -= dt * 0.1 * c.climate.z;
    c.chem.y -= dt * 0.2 * c.climate.z;
    let burnt = dt * 0.12 * c.climate.z;
    c.comp = normalizeComp(c.comp * (1.0 - burnt) + vec4f(0.0, 0.0, 0.0, burnt));
    c.life.w += burnt * 0.5;
    c.climate.y = max(0.0, c.climate.y - dt * 0.05);
    if (fuel < 0.05 || c.fluid.x > 0.02 || c.ground.z > 0.05) {
      c.climate.z -= dt * 0.7;
    } else {
      c.climate.z += dt * 0.5;
    }
    c.climate.z -= dt * rain * 800.0;
  } else if (fuel > 0.12 && c.fluid.x < 0.02 && rain < 0.0003 && c.climate.y < 0.85) {
    let chance = dt * heat * 0.4 * (0.9 - c.climate.y) * min(1.0, fuel);
    if (hash(p, 3u + iteration * 16u) < chance || (molten > 0.05 && hash(p, 4u + iteration * 16u) < dt * 2.0)) {
      c.climate.z = 0.25;
    }
  }
  c.climate.z = clamp(c.climate.z, 0.0, 1.0);
  c.life.x = clamp(c.life.x, 0.0, 1.0);
  c.life.y = clamp(c.life.y, 0.0, 1.0);
  c.chem.y = clamp(c.chem.y, 0.0, 1.0);
  dst[at] = c;
}
