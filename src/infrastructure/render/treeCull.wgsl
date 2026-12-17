struct Cell {
  ground: vec4f,
  fluid: vec4f,
  climate: vec4f,
  life: vec4f,
  comp: vec4f,
  flux: vec4f,
  chem: vec4f,
}

struct View {
  matrix: mat4x4f,
  eye: vec4f,
  grid: vec4f,
  focus: vec4f,
  clearings: array<vec4f, 12>,
}

struct Tree {
  place: vec4f,
  look: vec4f,
}

@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> cells: array<Cell>;
@group(0) @binding(2) var<storage, read_write> trees: array<Tree>;
@group(0) @binding(3) var<storage, read_write> draws: array<atomic<u32>>;

fn hash(value: u32) -> f32 {
  var h = value * 747796405u + 2891336453u;
  h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u;
  return f32((h >> 22u) ^ h) / 4294967296.0;
}

@compute @workgroup_size(64)
fn cull(@builtin(global_invocation_id) id: vec3u) {
  let side = u32(view.grid.x);
  let total = side * side;
  if (id.x >= total) {
    return;
  }
  let plot = view.grid.y;
  let meters = view.grid.z;
  let size = u32(plot / meters);
  let spacing = plot / f32(side);
  let x = (f32(id.x % side) + hash(id.x + 11u) * 0.9) * spacing;
  let z = (f32(id.x / side) + hash(id.x + 29u) * 0.9) * spacing;
  let at = min(u32(z / meters), size - 1u) * size + min(u32(x / meters), size - 1u);
  let life = cells[at].life;
  let bush = life.y <= 0.04 && life.x > 0.45 && cells[at].fluid.x < 0.05 && hash(id.x + 97u) < 0.12;
  if ((life.y <= 0.04 && !bush) || z - plot * 0.5 >= view.grid.w) {
    return;
  }
  for (var c = 0u; c < 12u; c++) {
    let clearing = view.clearings[c];
    let gap = distance(vec2f(x, z), clearing.xy);
    if (gap < clearing.z && hash(id.x + 131u) < 0.92 - 0.5 * smoothstep(clearing.z * 0.6, clearing.z, gap)) {
      return;
    }
  }
  let ground = cells[at].ground;
  let height = ground.x + ground.y + ground.z + ground.w + cells[at].fluid.y - 0.3;
  let root = vec3f(x - plot * 0.5, height, z - plot * 0.5);
  let clip = view.matrix * vec4f(root, 1.0);
  let margin = clip.w * 1.05 + 20.0;
  if (clip.w < -10.0 || abs(clip.x) > margin || abs(clip.y) > margin) {
    return;
  }
  if (bush) {
    if (distance(root, view.eye.xyz) > view.eye.w) {
      return;
    }
    let bushList = 24u + min(u32(hash(id.x + 53u) * 3.0), 2u);
    let place = atomicAdd(&draws[bushList * 4u + 1u], 1u);
    let size = hash(id.x + 47u) * 0.5 + 0.6;
    trees[bushList * total + place] = Tree(vec4f(root, size), vec4f(cells[at].climate.z, ground.z, cells[at].climate.y, hash(id.x + 71u)));
    return;
  }
  let close = view.focus.w > 0.0 && distance(vec2f(x, z), view.focus.xy) < view.focus.w;
  let thin = select(1.0, 0.4, close);
  let scale = (life.y * 0.5 + 0.34) * (hash(id.x + 47u) * 0.6 + 0.7) * thin;
  let kind = min(u32(life.z + 0.5), 3u);
  let far = u32(distance(root, view.eye.xyz) > view.eye.w);
  let list = (kind * 3u + min(u32(hash(id.x + 53u) * 3.0), 2u)) * 2u + far;
  let slot = atomicAdd(&draws[list * 4u + 1u], 1u);
  trees[list * total + slot] = Tree(vec4f(root, scale), vec4f(cells[at].climate.z, ground.z, cells[at].climate.y, hash(id.x + 71u)));
}
