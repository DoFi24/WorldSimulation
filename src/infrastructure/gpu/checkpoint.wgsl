struct Cell {
  ground: vec4f,
  fluid: vec4f,
  climate: vec4f,
  life: vec4f,
  comp: vec4f,
  flux: vec4f,
  chem: vec4f,
}

@group(0) @binding(0) var<storage, read_write> cells: array<Cell>;
@group(0) @binding(1) var<storage, read_write> packed: array<u32>;

fn halves(value: vec4f) -> vec2u {
  return vec2u(pack2x16float(value.xy), pack2x16float(value.zw));
}

fn floats(value: vec2u) -> vec4f {
  return vec4f(unpack2x16float(value.x), unpack2x16float(value.y));
}

@compute @workgroup_size(64)
fn pack(@builtin(global_invocation_id) id: vec3u) {
  let at = id.x + id.y * 4096u;
  if (at >= arrayLength(&cells)) {
    return;
  }
  let c = cells[at];
  let base = at * 14u;
  for (var i = 0u; i < 4u; i++) {
    packed[base + i] = bitcast<u32>(c.ground[i]);
  }
  var groups = array<vec4f, 5>(c.fluid, c.climate, c.life, c.comp, c.chem);
  for (var i = 0u; i < 5u; i++) {
    let both = halves(groups[i]);
    packed[base + 4u + i * 2u] = both.x;
    packed[base + 5u + i * 2u] = both.y;
  }
}

@compute @workgroup_size(64)
fn unpack(@builtin(global_invocation_id) id: vec3u) {
  let at = id.x + id.y * 4096u;
  if (at >= arrayLength(&cells)) {
    return;
  }
  let base = at * 14u;
  var c: Cell;
  for (var i = 0u; i < 4u; i++) {
    c.ground[i] = bitcast<f32>(packed[base + i]);
  }
  var groups: array<vec4f, 5>;
  for (var i = 0u; i < 5u; i++) {
    groups[i] = floats(vec2u(packed[base + 4u + i * 2u], packed[base + 5u + i * 2u]));
  }
  c.fluid = groups[0];
  c.climate = groups[1];
  c.life = groups[2];
  c.comp = groups[3];
  c.chem = groups[4];
  c.flux = vec4f(0.0);
  cells[at] = c;
}
