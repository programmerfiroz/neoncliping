import json
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
DATA.mkdir(exist_ok=True)
CONFIG_FILE = DATA / "config.json"

_lock = threading.Lock()

DEFAULT_CONFIG = {
    "channel_url": "",
    "channel_name": "",
    "channel_id": "",
    "sample_video_url": "",
    "youtube_api_key": "",
    "gemini_api_key": "",
    "google_access_token": "",
    "google_refresh_token": "",
    "auto_enabled": False,
    "content_types": ["live"],  # multi-select: "live", "video", "podcast"
    "seo_enabled": True,
    "accurate": "accurate",
    "mode": "fast",
    "layout": "stack",
    "facecam_preset": "tl",
    "cam": {"x": 0, "y": 0, "w": 0.24, "h": 0.32},
    "game": {"x": 0.24, "y": 0, "w": 0.76, "h": 1},
    "top": 32,
    "captions": True,
    "caption_style": "gta",
    "caption_y": 1450,
    "language": "",
    "count_mode": "auto",
    "min_len": 30,
    "max_len": 60,
    "processed_ids": [],  # list of video IDs already processed or seen
    "last_checked": 0,
    "last_status": "Idle",
}


def load_config() -> dict:
    with _lock:
        if not CONFIG_FILE.exists():
            return dict(DEFAULT_CONFIG)
        try:
            data = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
            merged = dict(DEFAULT_CONFIG)
            merged.update(data)
            return merged
        except Exception:
            return dict(DEFAULT_CONFIG)


def save_config(cfg: dict) -> dict:
    with _lock:
        DATA.mkdir(exist_ok=True)
        CONFIG_FILE.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
        return cfg


def update_config(patch: dict) -> dict:
    cfg = load_config()
    for k, v in patch.items():
        if k in DEFAULT_CONFIG:
            cfg[k] = v
    return save_config(cfg)


def is_processed(video_id: str) -> bool:
    cfg = load_config()
    return video_id in cfg.get("processed_ids", [])


def mark_processed(video_id: str) -> None:
    with _lock:
        if not CONFIG_FILE.exists():
            cfg = dict(DEFAULT_CONFIG)
        else:
            try:
                cfg = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
            except Exception:
                cfg = dict(DEFAULT_CONFIG)
        ids = cfg.get("processed_ids", [])
        if video_id and video_id not in ids:
            ids.append(video_id)
            # keep last 1000 IDs to avoid unbounded growth
            cfg["processed_ids"] = ids[-1000:]
            CONFIG_FILE.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
