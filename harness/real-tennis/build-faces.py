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

# 顔 A〜G。(標本の分類 2 つ, 乱数の種)
PICKS = [(1, 2, 21), (1, 3, 25), (1, 1, 24), (1, 0, 23), (0, 2, 21), (0, 3, 23), (0, 1, 25)]


def identity(a, b, seed):
  cond = np.zeros(6, np.float32)
  cond[a] = cond[2 + b] = 1
  x = np.concatenate([np.random.default_rng(seed).normal(0, .9, 64).astype(np.float32), cond])
  for i in range(5):
    x = x @ d[f'kernel_{i}'] + d[f'bias_{i}']
    if i < 4:
      x = np.maximum(x, 0)
  return np.clip(x, -3, 3)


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
faces = np.stack([place(base + np.tensordot(identity(*p), basis, 1))[used] for p in PICKS])

# 頂点の種類: 0 皮膚 1 唇 2 白目 3 虹彩 4 瞳 5 耳
kind = np.zeros(len(used), np.uint8)
for k, names in enumerate([['upper_lip', 'lower_lip'], ['scleras'], ['irises'], ['pupils'], ['ears']], 1):
  for n in names:
    kind[group[n][used]] = k

# 0.02 mm 刻みの 16bit。平均の頭 → 顔ごとの差の順に置き、上位と下位のバイトを分けて縮みやすくする
UNIT = 2e-5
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
