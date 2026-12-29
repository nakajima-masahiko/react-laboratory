"""GNM Head から、選手の顔の形だけを取り出して render/faces/faces.bin を作る。

使い方: python3 -I harness/real-tennis/build-faces.py gnm_head.npz identity_decoder_model.npz 出力先

- gnm_head.npz: https://github.com/google/GNM の Head v3.0
  (コミット ca7ed5b の 1 つ前の gnm/shape/data/versions/v3_0/gnm_head.npz)
- identity_decoder_model.npz: 同 main の gnm/shape/data/semantic_sampler/

どちらも Apache License 2.0。乱数の種を固定しているので、同じ入力からは同じ顔ができる。
"""
import gzip
import json
import sys

import numpy as np

model, decoder, out = sys.argv[1:4]
z, d = np.load(model), np.load(decoder)
base, basis, tri = z['template_vertex_positions'], z['vertex_identity_basis'], z['triangles']
group = dict(zip(z['vertex_group_names'].tolist(), z['vertex_groups'] > .5))

# 顔 A〜K。(標本の分類 2 つ, 乱数の種, まぶたの開き)
PICKS = [
    (1, 2, 103, .3), (1, 3, 102, 1), (1, 1, 101, .3), (1, 0, 104, .8), (0, 2, 103, 1), (0, 3, 103, .8),
    (0, 1, 104, .8), (0, 0, 104, 1), (1, 2, 104, .3), (1, 3, 103, .3), (1, 0, 101, .8),
]


def identity(a, b, seed, n=1):
  cond = np.zeros((n, 6), np.float32)
  cond[:, a] = cond[:, 2 + b] = 1
  x = np.concatenate([np.random.default_rng(seed).normal(0, 1, (n, 64)).astype(np.float32), cond], 1)
  for i in range(5):
    x = x @ d[f'kernel_{i}'] + d[f'bias_{i}']
    if i < 4:
      x = np.maximum(x, 0)
  return x


# そのまま標本を取ると、どれも全体の平均に近い、よく似た顔になる。
# 分類ごとの平均が全体の平均から離れる向きと、個人差を引き伸ばして、顔立ちの違いをはっきりさせる
mean = {(a, b): identity(a, b, 1, 2000).mean(0) for a in (0, 1) for b in range(4)}
center = np.mean(list(mean.values()), 0)
GROUP, PERSON = 2.4, 1.25
# まぶたを開く表情の成分（左右の目の 1 番目）
expression = z['expression_basis']
names = z['expression_names'].tolist()
eyelids = expression[names.index('left_eye_region_000')] + expression[names.index('right_eye_region_000')]


def shape(a, b, seed, lids):
  x = center + GROUP * (mean[a, b] - center) + PERSON * (identity(a, b, seed)[0] - mean[a, b])
  return base + np.tensordot(x, basis, 1) + lids * eyelids


# ゲームの頭の座標へ: 顔は -z、目の高さが 0、単位は m
def place(v):
  return np.stack([-v[..., 0], v[..., 1] - .304, .027 - v[..., 2]], -1)


b = place(base)
# 口の中と、首の筒に隠れる所を捨てる
cut = -.128 + np.maximum(0, b[:, 2] + .055) * .42
keep = (group['skin'] & ~group['mouth_sock'] & (b[:, 1] > cut)) | group['eye_interiors']
t = tri[keep[tri].all(1)]
used = np.unique(t)
remap = np.full(len(base), -1)
remap[used] = np.arange(len(used))
t = remap[t]
faces = np.stack([place(shape(*p))[used] for p in PICKS])

# 頂点の種類: 0 皮膚 1 唇 2 白目 3 虹彩 4 瞳 5 耳
kind = np.zeros(len(used), np.uint8)
for k, names in enumerate([['upper_lip', 'lower_lip'], ['scleras'], ['irises'], ['pupils'], ['ears']], 1):
  for n in names:
    kind[group[n][used]] = k

# 0.04 mm 刻みの 16bit。平均の頭 → 顔ごとの差の順に置き、上位と下位のバイトを分けて縮みやすくする
UNIT = 4e-5
q = np.round(np.concatenate([b[used][None], faces]) / UNIT).astype(np.int32)
q[1:] -= q[0]
flat = np.concatenate([np.diff(t.ravel(), prepend=0), q.transpose(0, 2, 1).ravel()]).astype(np.int32)
assert np.abs(flat).max() < 32768
u = flat.astype('<i2').view(np.uint8).reshape(-1, 2)
head = np.array([len(used), len(t), len(PICKS)], '<u4').tobytes()
raw = head + kind.tobytes() + u[:, 0].tobytes() + u[:, 1].tobytes()
with open(out, 'wb') as f:
  f.write(gzip.compress(raw, 9, mtime=0))
print(json.dumps({'vertices': len(used), 'triangles': len(t), 'faces': len(PICKS), 'raw': len(raw)}))
