fn valueNoise(p: vec2f) -> f32 {
  let i = vec2i(floor(p));
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let corner = vec4f(
    cornerNoise(i),
    cornerNoise(i + vec2i(1, 0)),
    cornerNoise(i + vec2i(0, 1)),
    cornerNoise(i + vec2i(1, 1)),
  );
  return mix(mix(corner.x, corner.y, u.x), mix(corner.z, corner.w, u.x), u.y);
}

fn cornerNoise(p: vec2i) -> f32 {
  var h = u32(p.x + 4096) * 374761393u + u32(p.y + 4096) * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return f32((h ^ (h >> 16u)) & 0xffffffu) / 16777216.0;
}

fn airInside(p: vec2i) -> bool {
  let n = airSize();
  return p.x >= 0 && p.y >= 0 && p.x < n && p.y < n;
}

@compute @workgroup_size(8, 8)
fn atmosphere(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (!airInside(p)) {
    return;
  }
  let n = airSize();
  let ratio = gridSize() / n;
  let dt = params.water.z;
  let old = airCell(p);
  var released = 0.0;
  var temperature = 0.0;
  for (var z = 0; z < ratio; z++) {
    for (var x = 0; x < ratio; x++) {
      let q = p * ratio + vec2i(x, z);
      let c = src[indexOf(q)];
      let lost = evaporation(c, airSample(q), dt * params.water.w);
      released += lost.x + lost.y;
      temperature += min(c.climate.x, params.world.w + 8.0);
    }
  }
  let count = f32(ratio * ratio);
  temperature = clamp(temperature / count, -30.0, 45.0) - 1.0;
  let meters = cellMeters() * f32(ratio);
  let here = (vec2f(p) + 0.5) * meters;
  let outside = vec4f(params.air.y * massHumidity(here) * saturation(params.world.w + massShift(here)), params.air.z, params.world.w + massShift(here), 0.0);
  let wind = windAt(p * ratio + vec2i(ratio / 2));
  let courant = clamp(wind * 40.0 * dt / meters, vec2f(-0.45), vec2f(0.45));
  var moved = old.xy;
  let fromX = p - vec2i(i32(sign(courant.x)), 0);
  let fromY = p - vec2i(0, i32(sign(courant.y)));
  var upX = outside.xy;
  var upY = outside.xy;
  if (airInside(fromX)) {
    upX = airCell(fromX).xy;
  }
  if (airInside(fromY)) {
    upY = airCell(fromY).xy;
  }
  moved += (upX - old.xy) * abs(courant.x) + (upY - old.xy) * abs(courant.y);
  var around = vec2f(0.0);
  for (var i = 0; i < 4; i++) {
    around += airCell(p + neighbor(i)).xy * 0.25;
  }
  moved = mix(moved, around, min(0.25, dt * 0.2));
  var vapor = moved.x + released / count;
  var cloud = moved.y;
  vapor += (outside.x - vapor) * min(1.0, dt * 0.04);
  cloud += (outside.y - cloud) * min(1.0, dt * 0.03);
  let drift = (vec2f(p) - params.world.yz * params.gas.w * 40.0 / meters) * 0.09;
  let patchiness = valueNoise(drift) * 0.65 + valueNoise(drift * 2.7) * 0.35;
  let centre = p * ratio + vec2i(ratio / 2);
  let uphill = vec2f(solid(src[indexOf(centre + vec2i(ratio, 0))]) - solid(src[indexOf(centre - vec2i(ratio, 0))]), solid(src[indexOf(centre + vec2i(0, ratio))]) - solid(src[indexOf(centre - vec2i(0, ratio))])) / (2.0 * meters);
  let climb = clamp(max(0.0, dot(wind, uphill)) * 1.8, 0.0, 0.4);
  let capacity = saturation(temperature) * (0.45 + 1.1 * patchiness) * (1.0 - clamp(frontLift(here) + climb, 0.0, 0.7)) * (1.0 - 0.15 * instability(vec4f(vapor, 0.0, temperature, 0.0)));
  let excess = vapor - capacity;
  if (excess > 0.0) {
    let condensed = excess * min(1.0, dt * 0.35);
    vapor -= condensed;
    cloud += condensed;
  } else {
    let dissolved = min(cloud, -excess * min(1.0, dt * 0.07));
    cloud -= dissolved;
    vapor += dissolved;
  }
  let fallen = rainAmount(old, dt * params.water.w);
  cloud = clamp(cloud - fallen, 0.0, 0.2);
  airOut[p.y * n + p.x] = vec4f(clamp(vapor, 0.0, 0.5), cloud, temperature, fallen / max(dt * params.water.w, 0.0001));
}

@compute @workgroup_size(8, 8)
fn seedClouds(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (!airInside(p)) {
    return;
  }
  let n = airSize();
  var air = airCell(p);
  let position = (vec2f(p) + 0.5) * cellMeters() * f32(gridSize() / n);
  for (var s = 0u; s < params.counts.y; s++) {
    let stamp = stamps[s];
    let mode = i32(stamp.info.x);
    if (mode != 26 && mode != 31) {
      continue;
    }
    let t = length(position - stamp.place.xy) / max(stamp.place.z, 16.0);
    if (t >= 1.0) {
      continue;
    }
    let add = stamp.place.w * pow(1.0 - t * t, 2.0);
    if (mode == 26) {
      air.y = min(0.2, air.y + add * 0.12);
      air.x += add * 0.02;
    } else {
      air.x = min(0.5, air.x + add * 0.05);
    }
  }
  airOut[p.y * n + p.x] = air;
}
