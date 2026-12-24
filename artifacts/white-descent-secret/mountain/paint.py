"""Paints the hidden mountain behind the secret courses on the course map.

python3 paint.py out.webp [width]   (needs numpy and Pillow)

A height field drawn column by column from front to back, lit by a low moon
on the left, with mist lying in the valleys. Same numbers, same picture.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

out = sys.argv[1]
W = int(sys.argv[2]) if len(sys.argv) > 2 else 1200
SS = int(sys.argv[3]) if len(sys.argv) > 3 else 2
w, h = W * SS, W * SS * 27 // 40
rng = np.random.default_rng(25)
perm = rng.permutation(256)
ang = rng.random(256) * 2 * np.pi
gx, gy = np.cos(ang).astype(np.float32), np.sin(ang).astype(np.float32)


def noise(x, y):
    xi, yi = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
    fx, fy = x - xi, y - yi
    u, v = fx**3 * (fx * (fx * 6 - 15) + 10), fy**3 * (fy * (fy * 6 - 15) + 10)

    def g(i, j):
        k = perm[(perm[(xi + i) & 255] + yi + j) & 255]
        return gx[k] * (fx - i) + gy[k] * (fy - j)

    a = g(0, 0) * (1 - u) + g(1, 0) * u
    b = g(0, 1) * (1 - u) + g(1, 1) * u
    return (a * (1 - v) + b * v) * 1.5


def ridged(x, y, octaves):
    s, amp, prev = 0, 0.5, 1
    for i in range(octaves):
        n = (1 - np.abs(noise(x, y))) ** 2
        s = s + n * amp * prev
        prev = np.clip(n * 1.2, 0, 1)
        amp *= 0.44
        x, y = x * 1.62 - y * 1.21 + 7.3, x * 1.21 + y * 1.62 - 3.1
    return s


# Peaks: x, distance, height, breadth.
PEAKS = [
    (0.55, 7.4, 3.6, 2.1),
    (-1.0, 7.9, 2.2, 1.7),
    (2.6, 8.8, 2.75, 1.7),
    (-3.7, 10.5, 2.9, 2.0),
    (5.4, 12.0, 3.3, 2.2),
    (-7.0, 15.0, 3.9, 2.8),
    (1.6, 17.0, 3.8, 3.2),
]


def height(x, y, octaves=9):
    wx = x + 0.22 * noise(x * 0.9 + 4, y * 0.9)
    wy = y + 0.22 * noise(x * 0.9 - 9, y * 0.9 + 5)
    base = np.zeros_like(x)
    for px, py, ph, pb in PEAKS:
        r = np.sqrt((wx - px) ** 2 + (wy - py) ** 2 + 0.004) / pb
        base = np.maximum(base, ph * np.exp(-1.25 * r) * np.clip(1.6 - 0.35 * r, 0, 1))
    r = ridged(wx * 0.75 + 1.7, wy * 0.75, octaves)
    # Rough on the peaks, soft where the snow lies deep in the valley.
    rough = np.clip(base / 1.1, 0, 1)
    soft = 0.30 * ridged(wx * 0.42 + 5, wy * 0.42 + 2, min(octaves, 3))
    return base * (0.66 + 0.60 * r) + soft * (1 - rough) + 0.2 * r * rough - 0.35


CAM, FOCAL, HORIZON = 0.95, 1.28, 0.66
steps = 1500 if W > 700 else 900
t = 2.6 * (24 / 2.6) ** (np.linspace(0, 1, steps) ** 1.0)
u = ((np.arange(w) + 0.5) / w - 0.5).astype(np.float32)
Y = np.repeat(t[:, None], w, 1).astype(np.float32)
X = Y * u[None] / FOCAL
light = np.array([-0.80, -0.30, 0.52])
light /= np.linalg.norm(light)

H = np.empty_like(X)
shade = np.empty_like(X)
slope = np.empty_like(X)
for a in range(0, steps, 100):
    s = slice(a, a + 100)
    x, y = X[s], Y[s]
    z = height(x, y)
    e = 0.0022 * y
    dx, dy = (height(x + e, y) - z) / e, (height(x, y + e) - z) / e
    n = np.sqrt(dx * dx + dy * dy + 1)
    lam = np.clip((-dx * light[0] - dy * light[1] + light[2]) / n, 0, 1)
    vis = np.ones_like(z)
    for d in (0.06, 0.14, 0.28, 0.5, 0.85, 1.3):
        top = height(x + light[0] * d, y + light[1] * d, 5)
        vis = np.minimum(vis, np.clip(1 - (top - z - light[2] * d) / (0.10 * d + 0.02), 0, 1))
    H[s], shade[s], slope[s] = z, lam * (0.12 + 0.88 * vis), 1 / n


def c(hex_):
    return np.array([int(hex_[i : i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


# Sky: deep blue, down to a last band of rose light behind the ridges.
v = np.linspace(0, 1, h, dtype=np.float32)
stops = [(0, "#0b1733"), (0.22, "#1a2f5a"), (0.42, "#3f5a8c"), (0.56, "#8c86ad"), (0.68, "#e0a9a5"), (1, "#f2c9ae")]
sky = np.stack([np.interp(v, [p for p, _ in stops], [c(k)[i] for _, k in stops]) for i in range(3)], -1)
img = np.repeat(sky[:, None], w, 1).astype(np.float32)
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32) / w
star = rng.random((420, 4))
layer = Image.new("L", (w, h))
d = ImageDraw.Draw(layer)
for sx, sy, sb, sr in star:
    r = (0.5 + 1.3 * sr**5) * w / 1300
    cx, cy = sx * w, sy**1.4 * h * 0.5
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=int(255 * (0.25 + 0.75 * sb) * (1 - sy * 0.8)))
img += (np.asarray(layer, np.float32) / 255)[..., None] * 0.9
# The aurora: a curtain that folds, brightest at its lower hem.
for x0, amp, lift, k, tone in ((0.0, 0.035, 0.150, 1.0, "#63e0c0"), (2.4, 0.045, 0.215, 0.6, "#8fb2ff")):
    f = lift + amp * np.sin(xx * 9 + x0) + 0.4 * amp * np.sin(xx * 23 + x0 * 2)
    up = f - yy
    rays = 0.62 + 0.38 * noise(xx * 60 + 3 * np.sin(yy * 9), yy * 2 + x0 + 9)
    band = np.where(up > 0, np.exp(-up / 0.075), np.exp(up / 0.022)) * rays
    band *= np.exp(-(((xx - 0.72 + 0.1 * x0) / 0.36) ** 2))
    img += band[..., None] * c(tone) * 0.36 * k
# The moon, over the left shoulder.
mx, my, mr = 0.235, 0.150, 0.040
rr = np.hypot(xx - mx, yy - my)
img += (np.exp(-rr / 0.055) * 0.42 + np.exp(-rr / 0.20) * 0.20)[..., None] * c("#fff0d2")
disc = np.clip((mr - rr) * w / 2, 0, 1)
face = 0.96 - 0.10 * np.clip(noise(xx * 42, yy * 42) + 0.25, 0, 1)
img = img * (1 - disc[..., None]) + (disc * face)[..., None] * c("#fff6e2")

# The land, front to back.
lit, dark, rock = c("#d9dcec"), c("#2f4878"), c("#1f2a47")
air_low, air_high = c("#9d9cc0"), c("#5a6da0")
low = np.full(w, h, np.int32)  # first row already covered, per column
cols = np.arange(w)
for i in range(steps):
    row = ((HORIZON * h) - (H[i] - CAM) / t[i] * FOCAL * w).astype(np.int32)
    row = np.clip(row, 0, h)
    hit = row < low
    if not hit.any():
        continue
    snow = np.clip((slope[i] - 0.36) / 0.14, 0, 1)
    base = rock * (0.55 + 1.5 * shade[i])[:, None]
    glow = dark + (lit - dark) * np.clip(shade[i] * 1.25, 0, 1)[:, None]
    col = base * (1 - snow)[:, None] + glow * snow[:, None]
    far = 1 - np.exp(-max(0, t[i] - 4.5) / 11)
    mist = np.exp(-np.clip(H[i] + 0.05, 0, 9) / 0.42) * np.clip((t[i] - 3.6) / 3.2, 0, 1)
    fog = np.clip(far + mist * 0.9, 0, 0.94)[:, None]
    air = air_low + (air_high - air_low) * np.clip(H[i] / 2.6, 0, 1)[:, None]
    col = col * (1 - fog) + air * fog
    n = int((low - row)[hit].max())
    for k in range(n):
        m = hit & (row + k < low)
        img[row[m] + k, cols[m]] = col[m]
    low = np.minimum(low, row)

pic = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))

# Banks of mist across the feet of the mountains.
small = (w // 4, h // 4)
my_, mx_ = np.mgrid[0 : small[1], 0 : small[0]].astype(np.float32) / small[0]
bank = np.zeros((small[1], small[0]), np.float32)
for y0, thick, k in ((0.435, 0.020, 0.55), (0.505, 0.028, 0.6)):
    wave = y0 + 0.014 * np.sin(mx_ * 7 + y0 * 40)
    cloud = np.clip(0.55 + noise(mx_ * 5 + y0 * 90, my_ * 22) * 0.9, 0, 1)
    bank = np.maximum(bank, np.exp(-(((my_ - wave) / thick) ** 2)) * cloud * k)
mask = Image.fromarray((bank * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(w / 400)).resize((w, h))
pic.paste(Image.new("RGB", (w, h), "#bdb9d6"), (0, 0), mask)

# Darker towards the bottom, where the wood stands and the light is gone.
px = np.asarray(pic, np.float32)
deep = np.clip((np.arange(h) / h - 0.62) / 0.38, 0, 1)[:, None, None] * 0.45
pic = Image.fromarray((px * (1 - deep) + 255 * c("#16244a") * deep).astype(np.uint8))

# Firs at the two lower corners, and one hut with a lamp in its window.
d = ImageDraw.Draw(pic)


def fir(x, foot, tall, tone):
    x, foot, tall = x * w, foot * w, tall * w
    lean = rng.random(40)
    n = 13
    pts = [(x, foot - tall)]
    for side in (1, -1):
        arm = []
        for j in range(1, n + 1):
            y = foot - tall * (1 - j / n) - tall * 0.03
            reach = tall * 0.20 * (j / n) ** 0.85 * (0.75 + 0.5 * lean[j + (20 if side < 0 else 0)])
            arm += [(x + side * reach, y + tall * 0.035), (x + side * reach * 0.42, y - tall * 0.005)]
        pts += arm if side > 0 else arm[::-1]
    d.polygon(pts, fill=tone)
    d.rectangle((x - tall * 0.012, foot - tall * 0.06, x + tall * 0.012, foot + tall * 0.05), fill=tone)


def hut(x, foot, s):
    x, foot, s = x * w, foot * w, s * w
    glow = Image.new("L", (w // 4, h // 4))
    g = ImageDraw.Draw(glow)
    g.ellipse([v / 4 for v in (x - s * 1.6, foot - s * 1.7, x + s * 1.8, foot + s * 1.0)], fill=150)
    glow = glow.filter(ImageFilter.GaussianBlur(s / 7)).resize((w, h))
    pic.paste(Image.new("RGB", (w, h), "#f0a45c"), (0, 0), glow)
    d.rectangle((x - s * 0.62, foot - s * 0.55, x + s * 0.62, foot + s * 0.1), fill="#1c2036")
    d.polygon([(x - s * 0.9, foot - s * 0.45), (x, foot - s * 1.15), (x + s * 0.9, foot - s * 0.45)], fill="#cfd6ea")
    d.rectangle((x - s * 0.16, foot - s * 0.38, x + s * 0.2, foot - s * 0.08), fill="#ffd993")


bottom = h / w

for tone, back, size, many in (("#1b2c52", 0.030, 0.105, 24), ("#101b38", -0.012, 0.145, 20)):
    for j in range(many):
        k = rng.random()
        off = 0.30 * k**1.3
        x = off if j % 2 else 1 - off * 0.9
        if 0.155 < x < 0.245:
            continue
        near = 1 - off / 0.34
        fir(x, bottom - back + 0.035 * (1 - near), size * (0.45 + 0.6 * near) * (0.8 + 0.4 * rng.random()), tone)
hut(0.2, bottom - 0.030, 0.017)
pic.resize((W, h // SS), Image.LANCZOS).save(out, quality=82, method=6)
