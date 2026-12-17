struct Cell {
  ground: vec4f,
  fluid: vec4f,
  climate: vec4f,
  life: vec4f,
  comp: vec4f,
  flux: vec4f,
  chem: vec4f,
}

@group(0) @binding(0) var<storage, read> cells: array<Cell>;
@group(0) @binding(1) var<storage, read_write> result: array<vec4f>;
@group(0) @binding(2) var<storage, read> air: array<vec4f>;

@compute @workgroup_size(8, 8)
fn summarize(@builtin(global_invocation_id) id: vec3u) {
  let size = u32(sqrt(f32(arrayLength(&result) / 4u)) + 0.5);
  if (id.x >= size || id.y >= size) {
    return;
  }
  let full = u32(sqrt(f32(arrayLength(&cells))) + 0.5);
  let airSize = u32(sqrt(f32(arrayLength(&air))) + 0.5);
  let ratio = full / size;
  var first = vec4f(0.0);
  var second = vec4f(0.0);
  var chemistry = vec2f(0.0);
  var foul = 0.0;
  var ice = 0.0;
  for (var z = 0u; z < ratio; z++) {
    for (var x = 0u; x < ratio; x++) {
      let c = cells[(id.y * ratio + z) * full + id.x * ratio + x];
      first += vec4f(c.ground.x + c.ground.y + c.ground.z + c.ground.w + c.fluid.y, c.fluid.x, c.fluid.y, c.climate.z);
      second += vec4f(c.life.x, c.life.y, c.ground.z, c.climate.x);
      chemistry += vec2f(c.chem.x, c.chem.z);
      ice += c.ground.w;
      let flow = c.flux.x + c.flux.y + c.flux.z + c.flux.w;
      var bloom = 0.0;
      if (c.fluid.x > 0.1) {
        bloom = (1.0 - smoothstep(0.1, 1.5, flow)) * smoothstep(17.0, 26.0, c.climate.x) * clamp(c.life.w + c.chem.w - 0.35, 0.0, 1.0);
      }
      foul += min(1.0, c.chem.w + bloom);
    }
  }
  let count = f32(ratio * ratio);
  let above = air[(id.y * airSize / size) * airSize + id.x * airSize / size];
  let at = (id.y * size + id.x) * 4u;
  result[at] = first / count;
  result[at + 1u] = second / count;
  result[at + 2u] = vec4f(above.w, above.x + above.y, chemistry / count);
  result[at + 3u] = vec4f(foul / count, ice / count, above.y, above.x);
}
