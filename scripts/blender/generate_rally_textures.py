"""
Procedural PBR texture generator for Rally Racing game (from scratch with NumPy + Pillow).
Generates Albedo, Normal, and Roughness maps for:
  - Wet Asphalt (with glossy puddle patches)
  - Summer Gravel / Dirt road
  - Winter Snow / Ice road (with tire tracks)
  - Ground / Valley grass-rock displacement hint
Outputs into godot/textures/
"""

import os
import numpy as np
from PIL import Image

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "godot", "textures")
os.makedirs(OUT_DIR, exist_ok=True)


def tileable_noise(size, scale, seed):
    rng = np.random.default_rng(seed)
    grid = rng.random((scale, scale), dtype=np.float32)
    y = np.linspace(0, scale, size, endpoint=False)
    x = np.linspace(0, scale, size, endpoint=False)
    yi = np.floor(y).astype(int)
    xi = np.floor(x).astype(int)
    yf = (y - yi)[:, None]
    xf = (x - xi)[None, :]
    # Smoothstep
    yf = yf * yf * (3.0 - 2.0 * yf)
    xf = xf * xf * (3.0 - 2.0 * xf)
    y0, y1 = yi % scale, (yi + 1) % scale
    x0, x1 = xi % scale, (xi + 1) % scale
    v00 = grid[np.ix_(y0, x0)]
    v10 = grid[np.ix_(y0, x1)]
    v01 = grid[np.ix_(y1, x0)]
    v11 = grid[np.ix_(y1, x1)]
    top = v00 * (1 - xf) + v10 * xf
    bot = v01 * (1 - xf) + v11 * xf
    return top * (1 - yf) + bot * yf


def fbm(size, octaves, base_scale=4, seed=42):
    out = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    for i in range(octaves):
        out += tileable_noise(size, base_scale * (2 ** i), seed + i * 17) * amp
        norm += amp
        amp *= 0.5
    return out / norm


def height_to_normal(h, strength=2.4):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * strength
    dz = np.ones_like(h)
    length = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6
    nx = (-dx / length) * 0.5 + 0.5
    ny = (-dy / length) * 0.5 + 0.5
    nz = (dz / length) * 0.5 + 0.5
    return np.stack([nx, ny, nz], axis=-1)


def save_rgb(arr, name):
    img = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), mode="RGB")
    img.save(os.path.join(OUT_DIR, name))


def save_gray(arr, name):
    img = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), mode="L")
    img.save(os.path.join(OUT_DIR, name))


def gen_asphalt(size=512):
    n_coarse = fbm(size, 4, 4, seed=101)
    n_fine = fbm(size, 3, 24, seed=202)
    h = n_coarse * 0.55 + n_fine * 0.45

    # Puddle mask (smooth dark glossy patches)
    puddle = np.clip((fbm(size, 3, 3, seed=303) - 0.56) * 6.5, 0.0, 1.0)

    # Albedo: dark asphalt with subtle aggregate speckles + road edge markings
    base = 0.16 + n_fine * 0.09 + n_coarse * 0.04
    base = base * (1.0 - puddle * 0.42)
    rgb = np.stack([base * 0.96, base * 0.98, base * 1.03], axis=-1)

    # Crisp white dashed center line & solid shoulder lines
    xs = np.linspace(0, 1, size, endpoint=False)[None, :]
    ys = np.linspace(0, 1, size, endpoint=False)[:, None]
    shoulder = (np.abs(xs - 0.08) < 0.012) | (np.abs(xs - 0.92) < 0.012)
    center_dash = (np.abs(xs - 0.50) < 0.010) & ((ys * 4.0) % 1.0 < 0.52)
    paint = (shoulder | center_dash).astype(np.float32) * (0.85 - n_fine * 0.25)
    rgb = rgb * (1.0 - paint[..., None]) + np.array([0.92, 0.88, 0.72])[None, None, :] * paint[..., None]

    # Roughness: puddles are mirror-smooth (0.06), wet asphalt (~0.52-0.78)
    rough = (0.76 - n_coarse * 0.22) * (1.0 - puddle) + 0.06 * puddle

    # Normal: flatten normals inside puddles
    nrm = height_to_normal(h * (1.0 - puddle * 0.85), strength=3.0)

    save_rgb(rgb, "asphalt_albedo.png")
    save_rgb(nrm, "asphalt_normal.png")
    save_gray(rough, "asphalt_roughness.png")


def gen_gravel(size=512):
    n_c = fbm(size, 4, 5, seed=401)
    n_f = fbm(size, 3, 28, seed=409)
    h = n_c * 0.5 + n_f * 0.5
    xs = np.linspace(0, 1, size, endpoint=False)[None, :]
    # Tire ruts
    ruts = np.exp(-((xs - 0.30) ** 2) / 0.008) + np.exp(-((xs - 0.70) ** 2) / 0.008)
    ruts = np.clip(ruts, 0.0, 1.0)
    r = 0.42 + n_c * 0.16 + n_f * 0.10 - ruts * 0.08
    g = 0.31 + n_c * 0.12 + n_f * 0.08 - ruts * 0.06
    b = 0.20 + n_c * 0.08 + n_f * 0.05 - ruts * 0.04
    rgb = np.stack([r, g, b], axis=-1)
    rough = np.clip(0.86 - ruts * 0.28 + n_f * 0.10, 0.40, 0.98)
    nrm = height_to_normal(h - ruts * 0.20, strength=3.4)
    save_rgb(rgb, "gravel_albedo.png")
    save_rgb(nrm, "gravel_normal.png")
    save_gray(rough, "gravel_roughness.png")


def gen_snow_road(size=512):
    n_c = fbm(size, 4, 4, seed=501)
    n_f = fbm(size, 3, 24, seed=509)
    h = n_c * 0.55 + n_f * 0.45
    xs = np.linspace(0, 1, size, endpoint=False)[None, :]
    ruts = np.clip(np.exp(-((xs - 0.30) ** 2) / 0.009) + np.exp(-((xs - 0.70) ** 2) / 0.009), 0.0, 1.0)
    # Cool blue-white packed snow, icy darker blue-grey ruts
    r = (0.82 + n_c * 0.10) * (1.0 - ruts * 0.28)
    g = (0.87 + n_c * 0.08) * (1.0 - ruts * 0.20)
    b = (0.94 + n_c * 0.05) * (1.0 - ruts * 0.08)
    rgb = np.stack([r, g, b], axis=-1)
    rough = np.clip(0.68 - ruts * 0.48 + n_f * 0.12, 0.14, 0.92)
    nrm = height_to_normal(h - ruts * 0.30, strength=2.8)
    save_rgb(rgb, "snow_road_albedo.png")
    save_rgb(nrm, "snow_road_normal.png")
    save_gray(rough, "snow_road_roughness.png")


def gen_grass_ground(size=512):
    n_c = fbm(size, 4, 5, seed=601)
    n_f = fbm(size, 3, 24, seed=607)
    h = n_c * 0.55 + n_f * 0.45
    r = 0.24 + n_c * 0.14 + n_f * 0.06
    g = 0.38 + n_c * 0.16 + n_f * 0.08
    b = 0.16 + n_c * 0.06 + n_f * 0.04
    rgb = np.stack([r, g, b], axis=-1)
    rough = np.clip(0.84 + n_f * 0.14 - n_c * 0.08, 0.55, 0.98)
    nrm = height_to_normal(h, strength=2.6)
    save_rgb(rgb, "terrain_grass_albedo.png")
    save_rgb(nrm, "terrain_grass_normal.png")
    save_gray(rough, "terrain_grass_roughness.png")


if __name__ == "__main__":
    gen_asphalt(512)
    gen_gravel(512)
    gen_snow_road(512)
    gen_grass_ground(512)
    print("DONE: Generated all Rally PBR textures (albedo/normal/roughness) in godot/textures/")
