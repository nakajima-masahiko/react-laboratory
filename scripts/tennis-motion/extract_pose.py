"""テニスの動画から骨格を推定し、1 本につき 1 つの JSON に書き出す。

準備:  pip install mediapipe opencv-python-headless
       モデル: https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/latest/pose_landmarker_heavy.task
使い方: python extract_pose.py <動画フォルダー> <出力フォルダー> <モデル.task>

動画そのものはリポジトリに入れない。出力の JSON も作業用で、コミットするのは
build-motions.mjs が作る平均フォーム (expert-motions.json) だけ。
"""
import json
import os
import sys
from multiprocessing import Pool

import cv2
import mediapipe as mp
from mediapipe.tasks.python import BaseOptions, vision


def extract(job):
    source, target, model = job
    if os.path.exists(target):
        return
    capture = cv2.VideoCapture(source)
    fps = capture.get(cv2.CAP_PROP_FPS)
    aspect = capture.get(cv2.CAP_PROP_FRAME_WIDTH) / max(1, capture.get(cv2.CAP_PROP_FRAME_HEIGHT))
    options = vision.PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=model),
        running_mode=vision.RunningMode.VIDEO,
        num_poses=1,
    )
    frames = []
    with vision.PoseLandmarker.create_from_options(options) as landmarker:
        while True:
            ok, image = capture.read()
            if not ok:
                break
            rgb = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(image, cv2.COLOR_BGR2RGB))
            result = landmarker.detect_for_video(rgb, int(len(frames) * 1000 / fps))
            if not result.pose_world_landmarks:
                frames.append(None)
                continue
            frames.append({
                "w": [[round(v, 4) for v in (p.x, p.y, p.z, p.visibility)] for p in result.pose_world_landmarks[0]],
                "i": [[round(p.x, 4), round(p.y, 4)] for p in result.pose_landmarks[0]],
            })
    capture.release()
    with open(target, "w") as f:
        json.dump({"fps": fps, "aspect": aspect, "frames": frames}, f)


def main():
    root, out, model = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    jobs = [
        (os.path.join(folder, name), os.path.join(out, os.path.splitext(name)[0] + ".json"), model)
        for folder, _, names in os.walk(root)
        for name in sorted(names)
        if name.lower().endswith((".avi", ".mp4", ".webm", ".mov"))
    ]
    with Pool(max(1, (os.cpu_count() or 2) - 1)) as pool:
        pool.map(extract, jobs, chunksize=4)
    print(f"{len(jobs)} videos")


if __name__ == "__main__":
    main()
