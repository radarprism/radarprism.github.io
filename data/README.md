# Data formats of the website

The page reads `data/manifest.json` and fills each gallery from it. To add a sample, put its files under `assets/` and add one entry to the right list. Nothing else needs to change.

Every path is relative to the site root. Empty lists show a placeholder.

## manifest.json

```json
{
  "links": { "paper": "https://...", "code": "https://github.com/..." },
  "slots": {
    "hero-video": { "video": "assets/video/v1_one_recording.mp4", "poster": "assets/video/v1_one_recording.png" },
    "pi-video":   { "video": "assets/video/pi_run.mp4", "poster": "assets/video/pi_run.png" }
  },
  "lists": {
    "cubelearn_activity": [ { "title": "Marching on the spot", "image": "...png", "pred": "...json", "caption": "..." } ],
    "cubelearn_hand":     [ same fields ],
    "cubelearn_arm":      [ same fields ],
    "hupr":           [ { "title": "Sequence 3, 12-22 s", "kind": "typical", "kpts": "...json", "video": "...mp4 (optional)" } ],
    "fourtu":         [ { "title": "0.8 m", "kind": "typical", "vitals": "...json", "image": "...png (optional)" } ],
    "ours_settings":  [ { "title": "Office, P05", "video": "...mp4", "poster": "...png" } ],
    "ours_pose":      [ same fields as hupr ],
    "ours_vitals":    [ same fields as fourtu ],
    "ours_positions": [ { "title": "Open lab, four positions", "image": "...png" } ],
    "pi_photos":      [ { "title": "Radar, DCA1000EVM, and Raspberry Pi 4B", "image": "...jpg" } ]
  }
}
```

Common fields: `title`; `caption` is one sentence shown under the sample; `alt` describes an image for screen readers.

The `pose_frames` manifest object maps each in-house sample ID to an ordered list of frames. Each frame has a `time` in seconds and a `src` path to a PNG. The sample ID matches the figure's `data-pose-sample` attribute in `index.html`.

## Prediction file (`pred`, CubeLearn)

```json
{ "task": "hand", "true_label": "swipe left",
  "top": [ { "label": "swipe left", "score": 0.91 }, { "label": "swipe right", "score": 0.05 }, { "label": "pinch", "score": 0.02 } ] }
```

The first bar is green when it equals `true_label`, red otherwise.

## Keypoint file (`kpts`, pose)

```json
{ "fps": 10, "image_size": [256, 256],
  "joints": ["r_ankle", "r_knee", "r_hip", "l_hip", "l_knee", "l_ankle", "r_wrist", "r_elbow", "r_shoulder", "l_shoulder", "l_elbow", "l_wrist", "neck", "head"],
  "gt_label": "Reference (camera)",
  "mpjpe_mean_px": 7.1,
  "frames": [ { "t": 0.0, "pred": [[x, y], ...], "gt": [[x, y], ...], "mpjpe_px": 6.8 } ] }
```

- Coordinates are pixels in `image_size`.
- Bones are drawn by joint name (`head`, `neck`, `l_/r_shoulder`, `elbow`, `wrist`, `hip`, `knee`, `ankle`; `left_`/`right_` also work). Joints in another order are fine. To draw other bones, add `"edges": [[i, j], ...]` with joint indices.
- A missing joint can be `null`.
- Keep a clip to about 10 s (100 frames at 10 fps).

## Vital-sign file (`vitals`)

```json
{ "duration_s": 60,
  "series":   { "t": [0.0, 0.05, ...], "disp_mm": [0.12, 0.15, ...] },
  "hr_track": { "t": [6, 7, ...], "bpm": [71.2, 71.8, ...], "ref_bpm": [70.0, 70.5, ...] },
  "resp":     { "est": 14.8, "ref": 15.0 },
  "hr":       { "est": 72.1, "ref": 71.0 },
  "range_cm": { "est": 81.6, "ref": 80.0 } }
```

- `series` is the chest displacement from the fine phase; downsample to at most 20 points per second.
- `hr_track` is the tracked heart rate (one value per 1 s hop) and, if available, the chest-strap reference.
- Any of `resp`, `hr`, `range_cm` may be left out.

## Size limits

- JSON: at most 300 KB each, three decimals.
- Video: MP4 (H.264), muted, at most 15 MB per clip; one PNG poster per video.
- Images: PNG or JPG. Aim for at least 1600 px wide for new figures and keep the native resolution of imported raster exports and pose frames.

## Local test

```
python -m http.server 8000
```

Open `http://localhost:8000/` for the real manifest, or `http://localhost:8000/?fixtures=1` for the synthetic test data in `dev/` (an orange banner marks it). `dev/` is not published.
