fn removeSolid(c: ptr<function, Cell>, amount: f32) {
  let fromLoose = min((*c).ground.y, amount);
  (*c).ground.y -= fromLoose;
  (*c).ground.x = max(0.0, (*c).ground.x - (amount - fromLoose));
}

fn shift(c: ptr<function, Cell>, delta: f32) {
  if (delta > 0.0) {
    (*c).ground.y += delta;
  } else {
    removeSolid(c, -delta);
  }
}

fn bare(c: Cell) -> f32 {
  return c.ground.x + c.ground.y;
}

@compute @workgroup_size(8, 8)
fn applyStamps(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (!inside(p)) {
    return;
  }
  let at = indexOf(p);
  var c = src[at];
  let position = (vec2f(p) + 0.5) * cellMeters();
  for (var s = 0u; s < params.counts.y; s++) {
    let stamp = stamps[s];
    let mode = i32(stamp.info.x);
    let radius = max(stamp.place.z, cellMeters());
    let amount = stamp.place.w;
    let offset = position - stamp.place.xy;
    let t = length(offset) / radius;
    if (t >= 1.6) {
      continue;
    }
    if (mode == 21) {
      var depth = 0.0;
      if (t < 1.0) {
        depth = amount * (1.0 - t * t);
      }
      let rim = amount * 0.3 * exp(-pow((t - 1.12) / 0.2, 2.0));
      removeSolid(&c, depth);
      c.ground.y += rim;
      if (t < 1.25) {
        c.life.x = 0.0;
        c.life.y = 0.0;
        c.ground.z = 0.0;
        c.ground.w = 0.0;
      }
      if (t < 0.8) {
        c.fluid.x *= 0.3;
      }
      continue;
    }
    if (t >= 1.0) {
      continue;
    }
    let w = pow(1.0 - t * t, 2.0);
    let add = amount * w;
    switch mode {
      case 0: {
        c.ground.y += add;
      }
      case 1: {
        removeSolid(&c, add);
      }
      case 2: {
        var average = 0.0;
        for (var i = 0; i < 4; i++) {
          average += bare(src[indexOf(p + neighbor(i) * 3)]);
        }
        shift(&c, (average * 0.25 - bare(c)) * min(1.0, add));
      }
      case 3: {
        shift(&c, (stamp.info.y - bare(c)) * min(1.0, add));
      }
      case 4: {
        let target_height = stamp.info.y - 4.0;
        if (bare(c) > target_height) {
          removeSolid(&c, min(bare(c) - target_height, add));
        }
      }
      case 5: {
        c.fluid.x += add;
        if (add > 0.002) {
          c.climate.z = max(0.0, c.climate.z - add * 25.0);
        }
      }
      case 6: {
        c.fluid.x = max(0.0, c.fluid.x - add);
        c.fluid.z = 0.0;
      }
      case 7: {
        c.fluid.y += add;
        c.fluid.w = 1.0;
      }
      case 8, 9, 10, 11, 12: {
        var pure = vec4f(0.0);
        if (mode == 8) {
          pure.x = 1.0;
        } else if (mode == 9) {
          pure.y = 1.0;
        } else if (mode == 10) {
          pure.z = 1.0;
        } else if (mode == 12) {
          pure.w = 1.0;
        }
        let top = min(c.ground.y, 0.6);
        c.comp = (c.comp * top + pure * add) / max(top + add, 0.0001);
        c.ground.y += add;
        if (add > 0.02) {
          c.life.x = max(0.0, c.life.x - add);
        }
        if (mode == 12) {
          c.life.x = max(0.0, c.life.x - add * 25.0);
          c.life.y = max(0.0, c.life.y - add * 14.0);
          c.life.w = min(1.0, c.life.w + add * 3.0);
        }
      }
      case 13: {
        c.ground.z += add;
      }
      case 14: {
        if (c.fluid.x < 0.1 && c.fluid.y < 0.01) {
          c.climate.y = max(c.climate.y, 0.45 * w);
          c.life.x = min(1.0, c.life.x + add * 0.5);
          if (hash(p, 7u) < 0.3 * w) {
            if (c.life.y < 0.01) {
              c.life.z = treeKindFor(c.climate.x, c.climate.y);
            }
            c.life.y = min(1.0, c.life.y + add);
          }
        }
      }
      case 15: {
        if (c.fluid.x < 0.1 && c.fluid.y < 0.01) {
          c.climate.y = max(c.climate.y, 0.45 * w);
          c.life.x = min(1.0, c.life.x + add);
        }
      }
      case 16: {
        if (c.fluid.x < 0.05) {
          c.climate.z = min(1.0, c.climate.z + add);
        }
      }
      case 17: {
        if (t < 0.7) {
          c.climate.w = max(c.climate.w, amount * 0.6);
          c.chem.z = max(c.chem.z, waterCapacity(c));
        }
      }
      case 18: {
        if (t < 0.7) {
          c.climate.w = min(c.climate.w, -amount * 0.08);
        }
      }
      case 19: {
        c.climate.w = 0.0;
      }
      case 20: {
        c.ground.x += add;
      }
      case 22: {
        let normal = stamp.info.zw;
        let jag = sin(position.x * 0.21) * cos(position.y * 0.17) * 6.0;
        let side = dot(offset, normal) + jag + sin(dot(offset, vec2f(-normal.y, normal.x)) * 0.045) * 14.0;
        let throwSide = clamp(side / 5.0, -1.0, 1.0);
        let drowned = params.world.x > 0.0 && bare(c) < params.world.x;
        let lift = throwSide * amount * w * 0.5;
        c.ground.x = max(0.0, c.ground.x + select(lift, min(lift, 0.0), drowned));
      }
      case 23: {
        c.ground.x += add;
      }
      case 24: {
        c.life.x = max(0.0, c.life.x - add);
        c.life.y = max(0.0, c.life.y - add * 1.5);
        c.ground.y = max(0.0, c.ground.y - add * 0.25);
        c.ground.z = max(0.0, c.ground.z - add);
        c.fluid.x = max(0.0, c.fluid.x - add * 0.3);
      }
      case 25: {
        c.ground.x = max(0.0, c.ground.x - add);
      }
      case 29: {
        c.life.x = max(0.0, c.life.x - add);
      }
      case 30: {
        c.life.y = max(0.0, c.life.y - add);
      }
      case 33: {
        c.chem.w = min(1.0, c.chem.w + add);
      }
      case 32: {
        c.fluid.x += add;
        c.chem.x = 1.0;
        c.climate.z = 0.0;
      }
      case 27: {
        c.climate.x = max(-40.0, c.climate.x - add);
      }
      case 28: {
        c.climate.x = min(90.0, c.climate.x + add);
      }
      default: {
      }
    }
  }
  c.comp = normalizeComp(c.comp);
  dst[at] = c;
}
