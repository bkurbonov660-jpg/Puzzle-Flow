"""
Generate crisp tileable procedural PBR textures (albedo, roughness, normal)
using Python + Pillow + NumPy (zero external downloads).

Outputs to public/textures/:
  - ground_albedo.png
  - ground_roughness.png
  - ground_normal.png
  - metal_panel_albedo.png
  - metal_panel_roughness.png
  - metal_panel_normal.png
"""

import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
TEX_DIR = os.path.join(REPO_ROOT, "public", "textures")
os.makedirs(TEX_DIR, exist_ok=True)


def fbm_noise(size, octaves=(4, 8, 16, 32, 64), weights=(0.35, 0.25, 0.18, 0.13, 0.09), seed=42):
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    for freq, w in zip(octaves, weights):
        grid = rng.random((freq, freq), dtype=np.float32)
        # Tileable upsampling using PIL wrap padding
        pad = np.pad(grid, 1, mode="wrap")
        img = Image.fromarray((pad * 255).astype(np.uint8), mode="L")
        up_size = int(size * (freq + 2) / freq)
        img_up = img.resize((up_size, up_size), resample=Image.BICUBIC)
        arr = np.asarray(img_up, dtype=np.float32) / 255.0
        margin = (up_size - size) // 2
        acc += arr[margin : margin + size, margin : margin + size] * w
    acc -= acc.min()
    mx = acc.max()
    if mx > 1e-6:
        acc /= mx
    return acc


def height_to_normal(height, strength=3.2):
    dx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    dy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    rgb = np.stack([(nx / norm) * 0.5 + 0.5, (ny / norm) * 0.5 + 0.5, (nz / norm) * 0.5 + 0.5], axis=-1)
    return Image.fromarray(np.clip(rgb * 255, 0, 255).astype(np.uint8), mode="RGB")


def generate_ground_textures(size=512):
    n_macro = fbm_noise(size, (4, 8, 16), (0.5, 0.3, 0.2), seed=101)
    n_detail = fbm_noise(size, (16, 32, 64, 128), (0.35, 0.3, 0.2, 0.15), seed=202)
    rng = np.random.default_rng(303)
    speck = rng.random((size, size), dtype=np.float32)

    # Neutral high-detail modulation albedo (multiplied with biome vertexColors!)
    # Rich blades/pebbles/clumps variation so grass, dirt road, and rock look organic
    tone = 0.72 + n_macro * 0.18 + n_detail * 0.18 + (speck - 0.5) * 0.08
    r = np.clip((tone + 0.015 * (n_macro - 0.5)) * 255, 0, 255)
    g = np.clip((tone + 0.028 * (n_detail - 0.45)) * 255, 0, 255)
    b = np.clip((tone - 0.022 * (n_macro - 0.5)) * 255, 0, 255)
    albedo = np.stack([r, g, b], axis=-1).astype(np.uint8)
    Image.fromarray(albedo, mode="RGB").save(os.path.join(TEX_DIR, "ground_albedo.png"))

    # Roughness (very matte earth/grass with tiny pebble variation)
    rough = np.clip((0.76 + (1.0 - n_detail) * 0.20 + (speck - 0.5) * 0.06) * 255, 0, 255).astype(np.uint8)
    Image.fromarray(rough, mode="L").save(os.path.join(TEX_DIR, "ground_roughness.png"))

    # Normal map for tactile surface relief
    height = n_macro * 0.35 + n_detail * 0.50 + speck * 0.15
    height_to_normal(height, strength=4.2).save(os.path.join(TEX_DIR, "ground_normal.png"))
    print("Generated ground_albedo.png, ground_roughness.png, ground_normal.png")


def generate_metal_panel_textures(size=512):
    n_wear = fbm_noise(size, (4, 8, 16, 32), (0.4, 0.3, 0.2, 0.1), seed=404)
    n_micro = fbm_noise(size, (32, 64, 128), (0.45, 0.35, 0.2), seed=505)

    # Neutral panel texture with riveted seams & subtle edge wear (multiplied by vehicle base color!)
    base = 0.88 + (n_wear - 0.5) * 0.12 + (n_micro - 0.5) * 0.05
    albedo_img = Image.fromarray(np.clip(base * 255, 0, 255).astype(np.uint8), mode="L").convert("RGB")
    draw_a = ImageDraw.Draw(albedo_img)

    height_img = Image.fromarray(np.clip((0.55 + (n_wear - 0.5) * 0.18 + (n_micro - 0.5) * 0.10) * 255, 0, 255).astype(np.uint8), mode="L")
    draw_h = ImageDraw.Draw(height_img)

    rough_img = Image.fromarray(np.clip((0.56 + (1.0 - n_wear) * 0.24 + (n_micro - 0.5) * 0.08) * 255, 0, 255).astype(np.uint8), mode="L")
    draw_r = ImageDraw.Draw(rough_img)

    # Crisp panel grid seams
    grid_lines = [0, 128, 256, 384]
    for g in grid_lines:
        draw_a.line([(g, 0), (g, size)], fill=(138, 140, 136), width=2)
        draw_a.line([(0, g), (size, g)], fill=(138, 140, 136), width=2)
        draw_h.line([(g, 0), (g, size)], fill=55, width=2)
        draw_h.line([(0, g), (size, g)], fill=55, width=2)
        draw_r.line([(g, 0), (g, size)], fill=215, width=2)
        draw_r.line([(0, g), (size, g)], fill=215, width=2)

        # Edge highlights / light paint chipping near seams
        draw_a.line([(g + 2, 0), (g + 2, size)], fill=(232, 232, 228), width=1)
        draw_a.line([(0, g + 2), (size, g + 2)], fill=(232, 232, 228), width=1)

    # Rivet rows along panels
    for g in grid_lines:
        for p in range(16, size, 24):
            for offset in (-8, 8):
                rx = (g + offset) % size
                ry = p
                draw_a.ellipse([rx - 2, ry - 2, rx + 2, ry + 2], fill=(162, 164, 160))
                draw_h.ellipse([rx - 2, ry - 2, rx + 2, ry + 2], fill=210)
                draw_r.ellipse([rx - 2, ry - 2, rx + 2, ry + 2], fill=105)

                draw_a.ellipse([ry - 2, rx - 2, ry + 2, rx + 2], fill=(162, 164, 160))
                draw_h.ellipse([ry - 2, rx - 2, ry + 2, rx + 2], fill=210)
                draw_r.ellipse([ry - 2, rx - 2, ry + 2, rx + 2], fill=105)

    # Subtle grime/scratch streaks
    rng = np.random.default_rng(707)
    for _ in range(90):
        x0 = int(rng.integers(0, size))
        y0 = int(rng.integers(0, size))
        ln = int(rng.integers(12, 48))
        draw_a.line([(x0, y0), (x0 + ln, y0 + int(rng.integers(-6, 6)))], fill=(236, 236, 234), width=1)
        draw_r.line([(x0, y0), (x0 + ln, y0 + int(rng.integers(-6, 6)))], fill=82, width=1)

    albedo_img.save(os.path.join(TEX_DIR, "metal_panel_albedo.png"))
    rough_img.save(os.path.join(TEX_DIR, "metal_panel_roughness.png"))
    h_arr = np.asarray(height_img.filter(ImageFilter.GaussianBlur(radius=0.5)), dtype=np.float32) / 255.0
    height_to_normal(h_arr, strength=5.0).save(os.path.join(TEX_DIR, "metal_panel_normal.png"))
    print("Generated metal_panel_albedo.png, metal_panel_roughness.png, metal_panel_normal.png")


if __name__ == "__main__":
    generate_ground_textures(512)
    generate_metal_panel_textures(512)
