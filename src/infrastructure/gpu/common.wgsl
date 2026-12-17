struct Cell {
  ground: vec4f,
  fluid: vec4f,
  climate: vec4f,
  life: vec4f,
  comp: vec4f,
  flux: vec4f,
  chem: vec4f,
}

struct Params {
  counts: vec4u,
  water: vec4f,
  world: vec4f,
  time: vec4f,
  air: vec4f,
  gas: vec4f,
  sun: vec4f,
  front0: vec4f,
  front1: vec4f,
  front2: vec4f,
  front3: vec4f,
  low0: vec4f,
  low1: vec4f,
}

struct Stamp {
  place: vec4f,
  info: vec4f,
}

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<uniform> stamps: array<Stamp, 64>;
@group(0) @binding(2) var<storage, read> src: array<Cell>;
@group(0) @binding(3) var<storage, read_write> dst: array<Cell>;
@group(0) @binding(4) var<storage, read_write> pipes: array<vec4f>;
@group(0) @binding(5) var<storage, read> hydroIn: array<vec4f>;
@group(0) @binding(6) var<storage, read_write> hydroOut: array<vec4f>;
@group(0) @binding(7) var<storage, read> airIn: array<vec4f>;
@group(0) @binding(8) var<storage, read_write> airOut: array<vec4f>;

const GRAVITY = 9.81;

fn gridSize() -> i32 {
  return i32(params.counts.x);
}

fn cellMeters() -> f32 {
  return params.water.y;
}

fn indexOf(p: vec2i) -> u32 {
  let n = gridSize();
  let q = clamp(p, vec2i(0), vec2i(n - 1));
  return u32(q.y * n + q.x);
}

fn inside(p: vec2i) -> bool {
  let n = gridSize();
  return p.x >= 0 && p.y >= 0 && p.x < n && p.y < n;
}

fn solid(c: Cell) -> f32 {
  return c.ground.x + c.ground.y + c.ground.z + c.ground.w + c.fluid.y;
}

fn hash(p: vec2i, salt: u32) -> f32 {
  var h = u32(p.x) * 374761393u + u32(p.y) * 668265263u + (params.counts.z + salt) * 1442695041u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return f32((h ^ (h >> 16u)) & 0xffffffu) / 16777216.0;
}

fn neighbor(i: i32) -> vec2i {
  var offsets = array<vec2i, 4>(vec2i(-1, 0), vec2i(1, 0), vec2i(0, -1), vec2i(0, 1));
  return offsets[i];
}

fn opposite(i: i32) -> i32 {
  var other = array<i32, 4>(1, 0, 3, 2);
  return other[i];
}

fn normalizeComp(comp: vec4f) -> vec4f {
  let positive = max(comp, vec4f(0.0));
  let total = positive.x + positive.y + positive.z + positive.w;
  return positive / max(total, 1.0);
}

fn treeKindFor(temperature: f32, moisture: f32) -> f32 {
  if (temperature < 9.0) {
    return 0.0;
  }
  if (temperature > 23.0 && moisture < 0.45) {
    return 2.0;
  }
  return 1.0;
}

fn airSize() -> i32 {
  return i32(params.gas.z);
}

fn airCell(p: vec2i) -> vec4f {
  let n = airSize();
  let q = clamp(p, vec2i(0), vec2i(n - 1));
  return airIn[q.y * n + q.x];
}

fn airSample(p: vec2i) -> vec4f {
  let ratio = f32(gridSize() / airSize());
  let at = (vec2f(p) + 0.5) / ratio - 0.5;
  let base = vec2i(floor(at));
  let f = at - vec2f(base);
  let top = mix(airCell(base), airCell(base + vec2i(1, 0)), f.x);
  let bottom = mix(airCell(base + vec2i(0, 1)), airCell(base + vec2i(1, 1)), f.x);
  return mix(top, bottom, f.y);
}

fn saturation(temperature: f32) -> f32 {
  return 0.02 * exp(0.06 * clamp(temperature, -40.0, 45.0));
}

fn instability(air: vec4f) -> f32 {
  let humid = clamp(air.x / saturation(air.z), 0.0, 1.5);
  return smoothstep(14.0, 26.0, air.z) * smoothstep(0.7, 1.0, humid);
}

fn rainAmount(air: vec4f, dt: f32) -> f32 {
  return max(0.0, air.y - (0.004 + 0.25 * saturation(air.z))) * min(1.0, dt * 0.12) * (1.0 + 2.0 * instability(air));
}

const TAU = 6.2831853;

fn frontPhase(pos: vec2f) -> f32 {
  let along = dot(pos, params.front0.xy) * params.front0.w - params.front0.z;
  let across = -pos.x * params.front0.y + pos.y * params.front0.x;
  return along + params.front1.x * sin(params.front1.y * across + params.front1.z);
}

fn airMass(pos: vec2f) -> f32 {
  return tanh(params.front1.w * sin(TAU * frontPhase(pos)));
}

fn massShift(pos: vec2f) -> f32 {
  if (params.front3.y > 0.5) {
    return 0.0;
  }
  return mix(params.front2.z, params.front2.x, airMass(pos) * 0.5 + 0.5);
}

fn massHumidity(pos: vec2f) -> f32 {
  if (params.front3.y > 0.5) {
    return 1.0;
  }
  return mix(params.front2.w, params.front2.y, airMass(pos) * 0.5 + 0.5);
}

fn frontLift(pos: vec2f) -> f32 {
  let wave = sin(TAU * frontPhase(pos));
  let band = exp(-pow(wave * 2.2, 2.0));
  return band * (0.75 - 0.25 * cos(TAU * frontPhase(pos))) * params.front3.x;
}

fn cyclone(pos: vec2f, low: vec4f) -> vec2f {
  let d = pos - low.xy;
  let reach = length(d);
  if (reach < 1.0 || low.w <= 0.0) {
    return vec2f(0.0);
  }
  let speed = low.w * (reach / low.z) * exp(1.0 - reach / low.z);
  let turn = cos(0.42);
  let inward = sin(0.42);
  return speed * vec2f((d.y / reach) * turn - (d.x / reach) * inward, (-d.x / reach) * turn - (d.y / reach) * inward);
}

fn synopticWind(pos: vec2f) -> vec2f {
  return params.world.yz + cyclone(pos, params.low0) + cyclone(pos, params.low1);
}

fn evaporation(c: Cell, air: vec4f, dt: f32) -> vec2f {
  let warmth = clamp((c.climate.x + 5.0) / 25.0, 0.0, 3.0);
  let dryness = clamp(1.0 - air.x / saturation(air.z), 0.0, 1.0);
  let windy = 0.6 + length(params.world.yz);
  let sunshine = clamp((params.sun.x - 0.38) / 0.62, 0.0, 1.0) * (1.0 - clamp(air.y * 4.0, 0.0, 0.8));
  let insolation = 0.5 + 1.1 * sunshine;
  let drive = dt * warmth * dryness * windy * params.air.x * insolation;
  var surface = 0.0016 * drive;
  if (c.fluid.y > 0.05) {
    surface += dt * 0.6;
  }
  if (c.climate.z > 0.05) {
    surface += dt * 0.05;
  }
  var soil = 0.0;
  if (c.fluid.x < 0.01 && c.ground.z < 0.05) {
    soil = min(c.climate.y / 3.0, 0.00045 * drive * (0.35 + c.life.x + c.life.y * 1.5));
  }
  return vec2f(min(c.fluid.x, surface), soil);
}

fn waterCapacity(c: Cell) -> f32 {
  return 0.3 + c.ground.y * 0.35;
}

fn permeability(c: Cell) -> f32 {
  if (c.ground.y < 0.1) {
    return 0.06;
  }
  let gravel = max(0.0, 1.0 - c.comp.x - c.comp.y - c.comp.z - c.comp.w);
  return c.comp.x * 1.0 + c.comp.y * 0.08 + c.comp.z * 0.45 + c.comp.w * 0.7 + gravel * 1.6;
}

fn windAt(p: vec2i) -> vec2f {
  let here = src[indexOf(p)];
  let east = src[indexOf(p + vec2i(12, 0))];
  let west = src[indexOf(p - vec2i(12, 0))];
  let south = src[indexOf(p + vec2i(0, 12))];
  let north = src[indexOf(p - vec2i(0, 12))];
  let pos = (vec2f(p) + 0.5) * cellMeters();
  var wind = synopticWind(pos);
  let reduced = vec2f(east.climate.x - west.climate.x + 0.09 * (solid(east) - solid(west)), south.climate.x - north.climate.x + 0.09 * (solid(south) - solid(north)));
  wind += clamp(reduced * 0.04, vec2f(-0.4), vec2f(0.4));
  let gradient = vec2f(solid(east) - solid(west), solid(south) - solid(north)) / (24.0 * cellMeters());
  let steep = length(gradient);
  if (steep > 0.01) {
    let uphill = gradient / steep;
    wind -= uphill * max(0.0, dot(wind, uphill)) * clamp(steep * 1.7, 0.0, 0.85);
  }
  let exposure = solid(here) - (solid(east) + solid(west) + solid(south) + solid(north)) * 0.25;
  wind *= clamp(1.0 + exposure * 0.06, 0.35, 1.9);
  let shore = vec2f(min(east.fluid.x, 1.0) - min(west.fluid.x, 1.0), min(south.fluid.x, 1.0) - min(north.fluid.x, 1.0));
  wind -= shore * (params.sun.x - 0.7) * 0.8;
  return wind;
}
