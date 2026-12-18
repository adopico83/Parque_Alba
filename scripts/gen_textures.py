#!/usr/bin/env python3
"""Genera las texturas PBR (color + relieve/normal + rugosidad) del juego.

Se usan cuando no se pueden descargar texturas CC0 de Poly Haven / AmbientCG.
Todo es ruido procedural repetible (sin costuras), así que las texturas son
creación propia y se publican como CC0. Requiere numpy y Pillow.

Uso:  python3 scripts/gen_textures.py
"""
import os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'textures')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(1983)


# ---------------------------------------------------------------- utilidades
def fbm(h, w, beta=2.0, lo=1.0, seed=None):
    """Ruido fractal periódico (se repite sin costuras) por síntesis espectral."""
    r = np.random.default_rng(seed) if seed is not None else rng
    n = r.standard_normal((h, w))
    fy = np.fft.fftfreq(h)[:, None] * h
    fx = np.fft.fftfreq(w)[None, :] * w
    f = np.sqrt(fx * fx + fy * fy)
    f[0, 0] = 1
    amp = 1.0 / np.maximum(f, lo) ** (beta / 2)
    amp[0, 0] = 0
    out = np.real(np.fft.ifft2(np.fft.fft2(n) * amp))
    out -= out.min()
    return out / max(out.max(), 1e-9)


def blur(a, r):
    """Desenfoque periódico (gaussiano por FFT)."""
    h, w = a.shape
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.fftfreq(w)[None, :]
    g = np.exp(-2 * (np.pi * r) ** 2 * (fx * fx + fy * fy))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))


def normal_from_height(hgt, strength):
    dx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * 0.5 * strength
    dy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * 0.5 * strength
    n = np.stack([-dx, dy, np.ones_like(hgt)], -1)   # convención OpenGL (Y arriba), la que usa three.js
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def save(name, arr, q=82, mode=None):
    a = np.clip(arr, 0, 1)
    if a.ndim == 2:
        img = Image.fromarray((a * 255).astype(np.uint8), 'L')
    elif a.shape[2] == 4:
        img = Image.fromarray((a * 255).astype(np.uint8), 'RGBA')
    else:
        img = Image.fromarray((a * 255).astype(np.uint8), 'RGB')
    p = os.path.join(OUT, name + '.webp')
    img.save(p, 'WEBP', quality=q, method=6, lossless=False)
    print(f'{name}.webp  {img.size[0]}x{img.size[1]}  {os.path.getsize(p) // 1024} KB')


def lerp(a, b, t):
    return a + (b - a) * t


def col(*rgb):
    return np.array(rgb, np.float32) / 255.0


def tint(gray, c0, c1):
    return lerp(c0[None, None, :], c1[None, None, :], gray[..., None])


def cells(h, w, cw, ch, jitter=0.0):
    """Índices de celda (losas, tablas...) para cada píxel."""
    y, x = np.mgrid[0:h, 0:w]
    return x // cw, y // ch, x % cw, y % ch


# ------------------------------------------------- losas de piedra de la plaza
def plaza_slabs():
    # 1024 px = 8 m (eje largo) x 8 m. Losas de 1 x 2 m; las dos primeras columnas forman la franja oscura.
    S, M = 1024, 128            # 128 px por metro
    gx, gy, lx, ly = cells(S, S, M, 2 * M)
    sid = (gx * 7 + gy * 13) % 97
    tone = (np.sin(sid * 12.9898) * 43758.5453) % 1.0
    grain = fbm(S, S, 1.2, seed=1)
    speck = fbm(S, S, 0.3, seed=2)
    cloud = fbm(S, S, 2.6, seed=3)
    dark = gx < 2
    base = np.where(dark, 0.56, 0.74) + (tone - 0.5) * 0.06 + (cloud - 0.5) * 0.08 + (grain - 0.5) * 0.07
    base += (speck > 0.78) * 0.05 - (speck < 0.2) * 0.05
    # junta: 4 px, con bisel suave
    jx = np.minimum(lx, M - 1 - lx)
    jy = np.minimum(ly, 2 * M - 1 - ly)
    j = np.minimum(jx, jy).astype(np.float32)
    joint = np.clip((j - 1.0) / 2.5, 0, 1)
    height = joint * (0.85 + 0.15 * cloud) + (grain - 0.5) * 0.06 + (tone - 0.5) * 0.04 * joint
    color = tint(np.clip(base, 0, 1), col(60, 60, 64), col(250, 248, 242)) * (0.78 + 0.22 * joint[..., None])
    color *= (1 + (tone[..., None] - 0.5) * np.array([0.03, 0.0, -0.03]))
    rough = np.clip(0.78 + (grain - 0.5) * 0.25 - (1 - joint) * -0.1, 0, 1)
    save('plaza_color', color)
    save('plaza_normal', normal_from_height(height, 9), q=88)
    save('plaza_rough', rough)


# --------------------------------------------------- caucho granulado (neutro)
def rubber():
    S = 512                    # 512 px = 1 m
    h = np.zeros((S, S), np.float32)
    c = np.zeros((S, S), np.float32)
    n = 9000
    ys = rng.integers(0, S, n)
    xs = rng.integers(0, S, n)
    rs = rng.uniform(1.5, 3.8, n)
    vs = rng.uniform(0.75, 1.15, n)
    yy, xx = np.mgrid[-5:6, -5:6]
    for y, x, r, v in zip(ys, xs, rs, vs):
        d = np.sqrt(yy * yy + xx * xx) / r
        bump = np.clip(1 - d * d, 0, 1)
        iy = (y + yy) % S
        ix = (x + xx) % S
        h[iy, ix] = np.maximum(h[iy, ix], bump * rng.uniform(0.7, 1.0))
        c[iy, ix] = np.where(bump > 0.05, v, c[iy, ix])
    c = np.where(c == 0, 0.8, c)
    shade = 0.78 + 0.22 * h
    color = np.clip(c * shade, 0, 1)
    rgb = np.repeat(color[..., None], 3, -1) * col(240, 240, 240)
    save('rubber_color', rgb)
    save('rubber_normal', normal_from_height(blur(h, 0.6), 4.0), q=88)
    save('rubber_rough', 0.88 + (1 - h) * 0.1)


# ------------------------------------------------------- césped artificial
def turf():
    S = 512                    # 512 px = 1 m
    h = fbm(S, S, 0.4, seed=4) * 0.3
    colv = fbm(S, S, 2.2, seed=5)
    blades = np.zeros((S, S), np.float32)
    n = 26000
    ys = rng.integers(0, S, n)
    xs = rng.integers(0, S, n)
    for y, x in zip(ys, xs):
        L = rng.integers(3, 8)
        dx = rng.integers(-1, 2)
        for k in range(L):
            yy = (y - k) % S
            xx = (x + (dx * k) // 3) % S
            blades[yy, xx] = max(blades[yy, xx], (k + 1) / L)
    h = h + blades * 0.7
    g = np.clip(0.45 + blades * 0.45 + (colv - 0.5) * 0.25, 0, 1)
    color = tint(g, col(28, 84, 34), col(118, 190, 92))
    save('turf_color', color)
    save('turf_normal', normal_from_height(blur(h, 0.5), 3.0), q=88)
    save('turf_rough', 0.7 + (1 - blades) * 0.2)


# ------------------------------------------- tierra con hierba (jardineras)
def soil_grass():
    S = 512
    big = fbm(S, S, 2.4, seed=6)
    fine = fbm(S, S, 0.6, seed=7)
    grassy = np.clip((big - 0.42) * 4, 0, 1)
    soil = tint(fine, col(70, 48, 32), col(128, 94, 64))
    grass = tint(fine, col(48, 92, 38), col(110, 160, 70))
    color = lerp(soil, grass, grassy[..., None])
    h = fine * 0.6 + grassy * 0.4
    save('soil_color', color)
    save('soil_normal', normal_from_height(h, 5), q=88)
    save('soil_rough', 0.9 - grassy * 0.1)


# ---------------------------------------------------------------- madera
def wood():
    W, H = 1024, 256           # una tabla larga, repetible en los dos ejes
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    warp = fbm(H, W, 2.0, seed=8)
    rings = np.sin((y / H * 22 + warp * 6) * np.pi) * 0.5 + 0.5
    streak = fbm(H, W, 0.8, seed=9)
    streak = blur(np.repeat(streak.mean(1, keepdims=True), W, 1) * 0.5 + streak * 0.5, 0.0)
    g = np.clip(0.35 + rings * 0.35 + (streak - 0.5) * 0.4, 0, 1)
    color = tint(g, col(96, 58, 30), col(196, 138, 84))
    h = rings * 0.3 + streak * 0.5
    save('wood_color', color)
    save('wood_normal', normal_from_height(h, 6), q=88)
    save('wood_rough', 0.62 + (1 - rings) * 0.2)


# --------------------------------------------------- metal pintado (teñible)
def painted_metal():
    S = 512
    peel = fbm(S, S, 0.9, seed=10)
    blot = fbm(S, S, 2.6, seed=11)
    scratch = np.zeros((S, S), np.float32)
    for _ in range(70):
        y0, x0 = rng.integers(0, S, 2)
        ang = rng.uniform(0, np.pi)
        L = rng.integers(8, 40)
        for t in range(L):
            yy = int(y0 + np.sin(ang) * t) % S
            xx = int(x0 + np.cos(ang) * t) % S
            scratch[yy, xx] = 1
    scratch = blur(scratch, 0.6)
    g = 0.93 + (blot - 0.5) * 0.08 - scratch * 0.25
    save('metal_color', np.repeat(g[..., None], 3, -1))
    save('metal_normal', normal_from_height(peel * 0.4 - scratch * 0.6, 2.5), q=88)
    save('metal_rough', np.clip(0.38 + (blot - 0.5) * 0.2 + scratch * 0.3, 0, 1))


# --------------------------------------------------------------- hormigón
def concrete():
    S = 512
    a = fbm(S, S, 2.0, seed=12)
    b = fbm(S, S, 0.5, seed=13)
    pores = (fbm(S, S, 0.1, seed=14) > 0.82).astype(np.float32)
    g = np.clip(0.62 + (a - 0.5) * 0.25 + (b - 0.5) * 0.12 - pores * 0.12, 0, 1)
    save('concrete_color', tint(g, col(70, 70, 70), col(250, 248, 242)))
    save('concrete_normal', normal_from_height(b * 0.5 - pores * 0.5, 3), q=88)
    save('concrete_rough', 0.85 + (b - 0.5) * 0.1)


# --------------------------------------------------------------- asfalto
def asphalt():
    S = 512
    a = fbm(S, S, 1.8, seed=15)
    b = fbm(S, S, 0.2, seed=16)
    stones = (b > 0.62).astype(np.float32) * 0.6 + (b > 0.75) * 0.4
    g = np.clip(0.28 + (a - 0.5) * 0.12 + stones * 0.12, 0, 1)
    save('asphalt_color', np.repeat(g[..., None], 3, -1))
    save('asphalt_normal', normal_from_height(blur(stones, 0.7) + a * 0.2, 4), q=88)
    save('asphalt_rough', 0.92 - stones * 0.1)


# ---------------------------------------------------------- teja rojiza
def roof_tiles():
    S = 1024                   # 1024 px = 4 m; tejas de 25 x 40 cm
    tw, th = 64, 102
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    row = (y // th).astype(int)
    xo = (x + (row % 2) * tw / 2) % S
    u = (xo % tw) / tw
    v = (y % th) / th
    tid = ((xo // tw).astype(int) * 31 + row * 17) % 101
    tone = (np.sin(tid * 78.233) * 12345.678) % 1.0
    curve = np.sin(u * np.pi)            # teja curva
    overlap = np.clip(v * 1.4, 0, 1)    # cada fila tapa a la anterior
    h = curve * 0.7 * overlap + overlap * 0.3
    grime = fbm(S, S, 2.4, seed=17)
    g = 0.5 + (tone - 0.5) * 0.35 + (grime - 0.5) * 0.3
    color = tint(np.clip(g, 0, 1), col(120, 42, 26), col(214, 104, 70)) * (0.55 + 0.45 * (0.35 + 0.65 * curve) * overlap)[..., None]
    save('roof_color', color)
    save('roof_normal', normal_from_height(blur(h, 0.8), 7), q=88)
    save('roof_rough', 0.72 + (grime - 0.5) * 0.2)


# ------------------------------------------- fachada: revoque con ventanas
def facade(name, brick=False):
    # una «bahía» de 3,2 m x 3 m (una ventana por planta); 512 x 480 px
    W, H = 512, 480
    PX = W / 3.2
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    n1 = fbm(H, W, 1.4, seed=18)
    n2 = fbm(H, W, 2.6, seed=19)
    if brick:
        bw, bh = 40, 14
        row = (y // bh).astype(int)
        xo = (x + (row % 2) * bw / 2) % W
        mort = ((xo % bw) < 3) | ((y % bh) < 3)
        bid = ((xo // bw).astype(int) * 13 + row * 7) % 53
        btone = (np.sin(bid * 4.1) * 9876.5) % 1.0
        g = 0.55 + (btone - 0.5) * 0.3 + (n1 - 0.5) * 0.2
        wall = tint(np.clip(g, 0, 1), col(130, 58, 40), col(212, 122, 88))
        wall = np.where(mort[..., None], col(205, 196, 180)[None, None, :] * (0.9 + 0.1 * n1[..., None]), wall)
        wh = np.where(mort, 0.0, 0.6 + n1 * 0.2)
        wr = np.where(mort, 0.95, 0.82)
    else:
        g = np.clip(0.88 + (n1 - 0.5) * 0.12 + (n2 - 0.5) * 0.08, 0, 1)
        wall = np.repeat(g[..., None], 3, -1) * col(252, 250, 246)
        wh = n1 * 0.25
        wr = 0.9 + (n1 - 0.5) * 0.08
    # ventana: hueco de 1,3 x 1,5 m con marco, alféizar y cristal
    x0, x1 = W / 2 - 0.65 * PX, W / 2 + 0.65 * PX
    y0, y1 = H * 0.2, H * 0.2 + 1.5 * PX
    inwin = (x > x0) & (x < x1) & (y > y0) & (y < y1)
    fr = 0.07 * PX
    glass = (x > x0 + fr) & (x < x1 - fr) & (y > y0 + fr) & (y < y1 - fr) & (np.abs(x - W / 2) > fr * 0.5) & (np.abs(y - (y0 + 0.55 * PX)) > fr * 0.5)
    sill = (x > x0 - 0.08 * PX) & (x < x1 + 0.08 * PX) & (y >= y1) & (y < y1 + 0.09 * PX)
    lintel = (x > x0 - 0.05 * PX) & (x < x1 + 0.05 * PX) & (y > y0 - 0.12 * PX) & (y <= y0)
    color = wall.copy()
    if not brick:
        color = np.where(lintel[..., None], color * 0.92, color)
    color = np.where(inwin[..., None], col(242, 242, 240)[None, None, :], color)          # marco blanco
    gl = np.clip((y - y0) / (y1 - y0), 0, 1)
    glass_c = lerp(col(64, 86, 112)[None, None, :], col(26, 34, 48)[None, None, :], gl[..., None])
    color = np.where(glass[..., None], glass_c, color)
    color = np.where(sill[..., None], col(228, 224, 216)[None, None, :], color)
    # sombra de contacto dentro del hueco (ambient occlusion pintada)
    d = np.minimum.reduce([x - x0, x1 - x, y - y0, y1 - y]) / PX
    ao = np.where(inwin, np.clip(0.55 + d * 3, 0.55, 1), 1)
    color = color * ao[..., None]
    h = np.where(inwin, -0.6, wh)
    h = np.where(inwin & ~glass, -0.35, h)
    h = np.where(sill, 0.4, h)
    h = np.where(lintel, wh + 0.15, h)
    rough = np.where(glass, 0.06, np.where(inwin, 0.45, wr))
    em = np.where(glass, 1.0, 0.0) * (0.8 + 0.2 * (1 - gl))
    save(name + '_color', color)
    save(name + '_normal', normal_from_height(blur(h, 0.7), 6), q=88)
    save(name + '_rough', rough)
    if not brick:
        save('window_emissive', np.stack([em, em * 0.78, em * 0.45], -1))


# ------------------------------------------------------- corteza y hojas
def bark():
    W, H = 256, 512
    v = fbm(H, W, 1.6, seed=20)
    ridges = np.abs(np.sin((np.arange(W)[None, :] / W * 9 + v * 2.5) * np.pi))
    h = ridges * 0.7 + v * 0.3
    g = np.clip(0.3 + h * 0.5, 0, 1)
    save('bark_color', tint(g, col(52, 38, 28), col(138, 112, 88)))
    save('bark_normal', normal_from_height(blur(h, 0.6), 7), q=88)


def leaves():
    """Atlas de ramilletes de hojas con transparencia (para tarjetas de las copas)."""
    S = 512
    rgba = np.zeros((S, S, 4), np.float32)
    hgt = np.zeros((S, S), np.float32)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    cx, cy = S / 2, S / 2
    pal = [col(60, 110, 40), col(84, 140, 52), col(110, 162, 64), col(46, 92, 34), col(132, 176, 74)]
    for i in range(240):
        a = rng.uniform(0, 2 * np.pi)
        r = np.sqrt(rng.uniform(0, 1)) * S * 0.4
        px, py = cx + np.cos(a) * r, cy + np.sin(a) * r
        ang = rng.uniform(0, np.pi)
        L, Wd = rng.uniform(26, 44), rng.uniform(11, 17)
        x0, x1 = int(max(px - L, 0)), int(min(px + L, S))
        y0, y1 = int(max(py - L, 0)), int(min(py + L, S))
        if x1 <= x0 or y1 <= y0:
            continue
        X = xx[y0:y1, x0:x1] - px
        Y = yy[y0:y1, x0:x1] - py
        u = X * np.cos(ang) + Y * np.sin(ang)
        v = -X * np.sin(ang) + Y * np.cos(ang)
        t = u / L
        width = Wd * np.sqrt(np.clip(1 - t * t, 0, 1)) * (1 - 0.3 * t)
        m = (np.abs(v) < width) & (np.abs(t) < 1)
        c = pal[rng.integers(0, len(pal))] * rng.uniform(0.85, 1.12)
        shade = (0.75 + 0.25 * (1 - np.abs(v) / np.maximum(width, 1e-3)))
        vein = np.where(np.abs(v) < 1.2, 0.85, 1.0)
        reg = rgba[y0:y1, x0:x1]
        reg[m, :3] = np.clip(c[None, :] * (shade[m] * vein[m])[:, None], 0, 1)
        reg[m, 3] = 1
        hh = hgt[y0:y1, x0:x1]
        hh[m] = (1 - np.abs(v[m]) / np.maximum(width[m], 1e-3)) * 0.6 + i / 240 * 0.4
    save('leaves_color', rgba, q=86)
    save('leaves_normal', normal_from_height(blur(hgt, 0.8), 5), q=88)


# ------------------------------------------------- tela de punto y pelo
def fabric():
    S = 256
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    knit = (np.sin(x / S * 64 * np.pi) * 0.5 + 0.5) * (np.sin((y + np.abs(((x / 4) % 8) - 4) * 2) / S * 96 * np.pi) * 0.5 + 0.5)
    fuzz = fbm(S, S, 0.5, seed=21)
    h = knit * 0.7 + fuzz * 0.3
    save('fabric_color', np.repeat((0.86 + h * 0.14)[..., None], 3, -1))
    save('fabric_normal', normal_from_height(blur(h, 0.5), 3.5), q=88)


def hair():
    W, H = 256, 256
    v = fbm(H, W, 1.0, seed=22)
    strands = blur(np.repeat(fbm(1, W, 0.3, seed=23), H, 0) * 0.8 + v * 0.2, 0.3)
    save('hair_color', np.repeat((0.78 + strands * 0.22)[..., None], 3, -1))
    save('hair_normal', normal_from_height(strands, 4), q=88)


def water():
    S = 512
    h = fbm(S, S, 2.4, seed=24) * 0.6 + fbm(S, S, 1.2, seed=25) * 0.4
    save('water_normal', normal_from_height(h, 9), q=88)


if __name__ == '__main__':
    plaza_slabs(); rubber(); turf(); soil_grass(); wood(); painted_metal(); concrete(); asphalt()
    roof_tiles(); facade('facade'); facade('brick', brick=True); bark(); leaves(); fabric(); hair(); water()
