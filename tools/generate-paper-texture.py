"""Procedurally generate tileable paper-fibre bump masks (original work, MIT).
Usage: python3 generate-paper-texture.py <out_dir>
Output: paper_{n,s,e,w}.png — 256x256 grayscale+alpha, directional lighting in alpha."""
import sys, numpy as np
from PIL import Image
out = sys.argv[1]
N = 256
rng = np.random.default_rng(20261208)

def spectral(beta, lo=1.0):
    w = rng.standard_normal((N, N))
    f = np.fft.fft2(w)
    ky = np.fft.fftfreq(N)[:, None] * N
    kx = np.fft.fftfreq(N)[None, :] * N
    k = np.sqrt(kx**2 + ky**2); k[0, 0] = 1
    amp = 1 / np.maximum(k, lo) ** beta
    amp[0, 0] = 0
    h = np.real(np.fft.ifft2(f * amp))
    return (h - h.mean()) / h.std()

h = 0.3 * spectral(1.8, 3) + 0.6 * spectral(1.0, 26) + 0.05 * spectral(0.3, 60)

# fibres: short wrapped strokes of random direction
fib = np.zeros((N, N))
for _ in range(350):
    x, y = rng.uniform(0, N, 2)
    ang = rng.uniform(0, np.pi)
    length = rng.uniform(6, 28)
    strength = rng.uniform(0.3, 1.0) * rng.choice([-1, 1], p=[0.3, 0.7])
    for t in np.linspace(0, length, int(length * 2)):
        xi = int(x + np.cos(ang) * t) % N
        yi = int(y + np.sin(ang) * t) % N
        fib[yi, xi] += strength
# soften fibres with periodic blur
fk = np.fft.fft2(fib)
ky = np.fft.fftfreq(N)[:, None]; kx = np.fft.fftfreq(N)[None, :]
fib = np.real(np.fft.ifft2(fk * np.exp(-(kx**2 + ky**2) * (2 * np.pi * 0.8) ** 2)))
fib = (fib - fib.mean()) / (fib.std() + 1e-9)
h = h + 0.22 * fib
# soften overall relief (periodic gaussian)
hk = np.fft.fft2(h)
h = np.real(np.fft.ifft2(hk * np.exp(-(kx**2 + ky**2) * (2 * np.pi * 0.8) ** 2)))
h = (h - h.mean()) / h.std()

# normals (tileable central differences)
dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5
dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
strength = 2.2
nx, ny, nz = -dx * strength, -dy * strength, np.ones_like(h)
norm = np.sqrt(nx**2 + ny**2 + nz**2)
nx, ny, nz = nx / norm, ny / norm, nz / norm

dirs = {"n": (0, -1), "s": (0, 1), "e": (1, 0), "w": (-1, 0)}
for name, (lx, ly) in dirs.items():
    L = np.array([lx, ly, 0.6]); L = L / np.linalg.norm(L)
    shade = nx * L[0] + ny * L[1] + nz * L[2]
    # map to alpha: emphasise facets facing the light, like a lit paper relief
    s = (shade - np.percentile(shade, 2)) / (np.percentile(shade, 99.5) - np.percentile(shade, 2))
    a = (0.04 + 0.96 * np.clip(s, 0, 1) ** 2.4) * 0.83
    img = np.zeros((N, N, 2), np.uint8)
    img[..., 0] = 255
    img[..., 1] = (a * 255).round().astype(np.uint8)
    Image.fromarray(img, "LA").save(f"{out}/paper_{name}.png", optimize=True)
    print(name, img[..., 1].min(), img[..., 1].max(), round(float(img[..., 1].mean()), 1))
