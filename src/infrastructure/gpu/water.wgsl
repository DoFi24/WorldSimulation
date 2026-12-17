fn aquifer(c: Cell) -> f32 {
  return smoothstep(0.08, 0.6, c.chem.z / max(waterCapacity(c), 0.05));
}

@compute @workgroup_size(8, 8)
fn prepareWater(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (!inside(p)) {
    return;
  }
  let at = indexOf(p);
  let c = src[at];
  hydroOut[at] = vec4f(c.fluid.x, c.fluid.z, solid(c), max(c.climate.w, 0.0) * aquifer(c));
  pipes[at] = c.flux;
}

fn waterHead(p: vec2i, own: f32) -> f32 {
  if (inside(p)) {
    let other = hydroIn[indexOf(p)];
    return other.z + other.x;
  }
  if (params.world.x > 0.0) {
    return max(own, params.world.x);
  }
  return own - 0.6;
}

@compute @workgroup_size(8, 8)
fn waterFlux(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (!inside(p)) {
    return;
  }
  let at = indexOf(p);
  let h = hydroIn[at];
  let previous = pipes[at];
  let dt = params.water.x;
  let level = h.z + h.x;
  var flux = vec4f(0.0);
  let damping = mix(0.99, 0.9993, smoothstep(0.3, 4.0, h.x));
  for (var i = 0; i < 4; i++) {
    let drop = level - waterHead(p + neighbor(i), h.z);
    flux[i] = max(0.0, previous[i] * damping + dt * GRAVITY * cellMeters() * drop);
  }
  let total = flux.x + flux.y + flux.z + flux.w;
  let available = h.x * cellMeters() * cellMeters();
  if (total * dt > available) {
    flux *= available / max(total * dt, 0.000001);
  }
  if (h.x < 0.0005) {
    flux = vec4f(0.0);
  }
  pipes[at] = flux;
}

@compute @workgroup_size(8, 8)
fn waterMove(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (!inside(p)) {
    return;
  }
  let at = indexOf(p);
  var h = hydroIn[at];
  let own = pipes[at];
  let dt = params.water.x;
  let area = cellMeters() * cellMeters();
  let concentration = h.y / max(h.x, 0.001);
  var out = 0.0;
  var incoming = 0.0;
  var carried = 0.0;
  for (var i = 0; i < 4; i++) {
    out += own[i];
    let q = p + neighbor(i);
    if (inside(q)) {
      let other = hydroIn[indexOf(q)];
      let flow = pipes[indexOf(q)][opposite(i)];
      incoming += flow;
      carried += flow * min(1.0, other.y / max(other.x, 0.001));
    }
  }
  h.x = max(0.0, h.x + dt * (incoming - out) / area) + h.w * dt * 0.15 * params.water.w;
  h.y = max(0.0, h.y + dt * (carried - out * min(1.0, concentration)) / area);
  let n = gridSize();
  if (params.world.x > 0.0 && (p.x == 0 || p.y == 0 || p.x == n - 1 || p.y == n - 1)) {
    h.x = max(0.0, params.world.x - h.z);
    h.y = 0.0;
  }
  hydroOut[at] = h;
}

@compute @workgroup_size(8, 8)
fn resolveWater(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (!inside(p)) {
    return;
  }
  let at = indexOf(p);
  var c = src[at];
  let h = hydroIn[at];
  c.fluid.x = h.x;
  c.fluid.z = h.y;
  c.flux = pipes[at];
  dst[at] = c;
}

fn entrenched(p: vec2i, own: f32, depth: f32) -> bool {
  let across = solid(src[indexOf(p + vec2i(3, 0))]) + solid(src[indexOf(p + vec2i(-3, 0))]);
  let along = solid(src[indexOf(p + vec2i(0, 3))]) + solid(src[indexOf(p + vec2i(0, -3))]);
  return max(across, along) * 0.5 - own > 0.4 + min(depth, 1.5);
}

const UNDERCUT_PUSH = 0.8;
const UNDERCUT_RATE = 0.006;
const UNDERCUT_LOW_BANK = 1.2;

fn undercut(bank: Cell, wet: Cell, toward: f32) -> f32 {
  if (wet.fluid.x < 0.2 || bank.fluid.x > 0.02 || bank.ground.y < 0.05) {
    return 0.0;
  }
  let push = toward / (cellMeters() * wet.fluid.x);
  let rise = solid(bank) - solid(wet) - wet.fluid.x;
  if (push < UNDERCUT_PUSH || rise < -0.001 || rise > UNDERCUT_LOW_BANK) {
    return 0.0;
  }
  let holding = 1.0 - 0.8 * max(bank.life.x, bank.life.y);
  let dt = params.time.w * params.time.x;
  return min(min(UNDERCUT_RATE * (push - UNDERCUT_PUSH) * dt * holding, 0.01), bank.ground.y * 0.5);
}

@compute @workgroup_size(8, 8)
fn erode(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (!inside(p)) {
    return;
  }
  let at = indexOf(p);
  var c = src[at];
  let dt = params.time.w;
  let depth = c.fluid.x;
  var through = vec2f(0.0);
  let left = src[indexOf(p + vec2i(-1, 0))];
  let right = src[indexOf(p + vec2i(1, 0))];
  let up = src[indexOf(p + vec2i(0, -1))];
  let down = src[indexOf(p + vec2i(0, 1))];
  through.x = (left.flux.y - c.flux.x + c.flux.y - right.flux.x) * 0.5;
  through.y = (up.flux.w - c.flux.z + c.flux.w - down.flux.z) * 0.5;
  let speed = min(8.0, length(through) / (cellMeters() * max(depth, 0.08)));
  let gradient = vec2f(solid(right) - solid(left), solid(down) - solid(up)) / (2.0 * cellMeters());
  let slope = clamp(length(gradient), 0.04, 1.0);
  let capacity = 0.09 * speed * slope * smoothstep(0.003, 0.08, depth) * min(depth * 4.0, 1.0);
  let protection = 1.0 - 0.8 * max(c.life.x, c.life.y);
  let outfall = min(min(solid(left), solid(right)), min(solid(up), solid(down)));
  let room = max(0.0, solid(c) - outfall);
  if (capacity > c.fluid.z && c.fluid.y < 0.01 && room > 0.0 && !entrenched(p, solid(c), depth)) {
    let wanted = min(min((capacity - c.fluid.z) * 0.6 * dt * params.time.x * protection, 0.02), room * 0.25);
    let fromLoose = min(c.ground.y, wanted);
    let fromRock = min(c.ground.x, (wanted - fromLoose) * 0.12);
    c.ground.y -= fromLoose;
    c.ground.x -= fromRock;
    c.fluid.z += fromLoose + fromRock;
    if (fromLoose > 0.0005) {
      c.life.x = max(0.0, c.life.x - fromLoose * 2.0);
    }
  } else {
    let mouth = smoothstep(0.5, 2.0, depth) * (1.0 - smoothstep(0.3, 1.2, speed));
    let settled = min(c.fluid.z, (c.fluid.z - capacity) * min(1.0, (0.7 + 2.3 * mouth) * dt));
    if (settled > 0.0) {
      let top = min(c.ground.y, 0.6);
      var grain = vec4f(0.12, 0.5, 0.38, 0.0);
      if (speed > 2.5) {
        grain = vec4f(0.06, 0.0, 0.0, 0.0);
      } else if (speed > 0.6) {
        grain = vec4f(0.82, 0.08, 0.1, 0.0);
      }
      c.comp = (c.comp * top + grain * settled) / max(top + settled, 0.0001);
      c.ground.y += settled;
      c.fluid.z -= settled;
      c.life.w = min(1.0, c.life.w + settled * 20.0 * (1.0 - smoothstep(0.4, 1.2, speed)));
    }
  }
  var lost = 0.0;
  var gained = 0.0;
  for (var i = 0; i < 4; i++) {
    let other = src[indexOf(p + neighbor(i))];
    let toward = other.flux[opposite(i)];
    if (depth <= 0.02) {
      lost += undercut(c, other, toward);
    } else {
      gained += undercut(other, c, c.flux[i]);
    }
  }
  c.ground.y -= lost;
  c.fluid.z += gained;
  if (depth < 0.004) {
    c.ground.y += c.fluid.z;
    c.fluid.z = 0.0;
  }
  c.comp = normalizeComp(c.comp);
  dst[at] = c;
}
