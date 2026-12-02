import json
import os
import re
import ssl
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path
import yt_dlp
from config_store import load_config, update_config, is_processed, mark_processed

TAB_MAP = {
    "live": "/streams",
    "video": "/videos",
    "podcast": "/podcasts",
}

_watcher_started = False
_trigger_callback = None


def _ssl_context():
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except Exception:
        return ssl._create_unverified_context()


def _get_youtube_api_key(override: str = "") -> str:
    if override and override.strip():
        return override.strip()
    cfg_key = (load_config().get("youtube_api_key") or "").strip()
    if cfg_key:
        return cfg_key
    env_key = os.environ.get("YOUTUBE_API_KEY", "").strip()
    if env_key:
        return env_key
    env_file = Path(__file__).resolve().parent / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == "YOUTUBE_API_KEY":
                return v.strip().strip('"').strip("'")
    return ""


def _yt_api_get(endpoint: str, params: dict) -> dict:
    qs = urllib.parse.urlencode(params)
    url = f"https://www.googleapis.com/youtube/v3/{endpoint}?{qs}"
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=15, context=_ssl_context()) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _normalize_channel_url(url: str) -> str:
    u = (url or "").strip().rstrip("/")
    if not u:
        return ""
    if u.startswith("@"):
        return f"https://www.youtube.com/{u}"
    if "youtube.com" not in u and "youtu.be" not in u:
        if u.startswith("UC") and len(u) >= 20:
            return f"https://www.youtube.com/channel/{u}"
        return f"https://www.youtube.com/@{u}"
    for suffix in ("/streams", "/videos", "/podcasts", "/shorts", "/featured"):
        if u.endswith(suffix):
            u = u[: -len(suffix)]
    return u


def _resolve_via_api(channel_url: str, api_key: str) -> tuple[str, str, str]:
    base = _normalize_channel_url(channel_url)
    params = {"part": "snippet,contentDetails", "key": api_key}
    m_id = re.search(r"/channel/(UC[\w-]+)", base)
    m_handle = re.search(r"/@([\w.-]+)", base)
    if m_id:
        params["id"] = m_id.group(1)
    elif m_handle:
        params["forHandle"] = m_handle.group(1)
    else:
        raise ValueError("Use a /channel/UC... URL or /@handle URL.")

    data = _yt_api_get("channels", params)
    items = data.get("items") or []
    if not items:
        raise ValueError("Channel not found via YouTube Data API. Check URL or API key.")
    ch = items[0]
    ch_id = ch["id"]
    ch_name = ch["snippet"]["title"]
    uploads_id = ch["contentDetails"]["relatedPlaylists"]["uploads"]
    return ch_name, ch_id, uploads_id


def _fetch_tab_entries(channel_url: str, tab_suffix: str, limit: int = 5) -> tuple[str, str, list[dict]]:
    target = _normalize_channel_url(channel_url) + tab_suffix
    opts = {
        "quiet": True,
        "no_warnings": True,
        "extract_flat": True,
        "playlistend": limit,
        "nocheckcertificate": True,
        "extractor_args": {"youtube": {"player_client": ["android_creator", "tv_embedded"]}},
    }
    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(target, download=False)
    ch_name = info.get("channel") or info.get("uploader") or info.get("title") or "YouTube Channel"
    ch_id = info.get("channel_id") or info.get("uploader_id") or ""
    entries = [e for e in (info.get("entries") or []) if e and e.get("id")]
    return ch_name, ch_id, entries


def resolve_channel(channel_url: str, api_key: str = "") -> dict:
    """Verify a YouTube channel (using YouTube Data API v3 if key provided) and mark recent items as seen."""
    base = _normalize_channel_url(channel_url)
    if not base:
        raise ValueError("Please enter a valid YouTube channel URL or @handle.")

    key = _get_youtube_api_key(api_key)
    if key:
        ch_name, ch_id, uploads_id = _resolve_via_api(base, key)
        try:
            pl = _yt_api_get("playlistItems", {"part": "contentDetails", "playlistId": uploads_id, "maxResults": 10, "key": key})
            for item in pl.get("items") or []:
                vid = item.get("contentDetails", {}).get("videoId")
                if vid:
                    mark_processed(vid)
        except Exception:
            pass
        patch = {
            "channel_url": base,
            "channel_name": ch_name,
            "channel_id": ch_id,
            "youtube_api_key": key,
            "last_status": f"Connected via API: {ch_name}",
        }
        return update_config(patch)

    # Fallback to yt-dlp if no API key
    ch_name, ch_id, entries = _fetch_tab_entries(base, "/videos", limit=5)
    for e in entries:
        mark_processed(e["id"])
    try:
        _, _, stream_entries = _fetch_tab_entries(base, "/streams", limit=5)
        for e in stream_entries:
            mark_processed(e["id"])
    except Exception:
        pass

    return update_config({
        "channel_url": base,
        "channel_name": ch_name,
        "channel_id": ch_id,
        "last_status": f"Connected to {ch_name}",
    })


def check_channel_once() -> dict:
    """Check selected tabs for new, unprocessed videos/streams/podcasts."""
    cfg = load_config()
    base = cfg.get("channel_url", "").strip()
    ch_id = cfg.get("channel_id", "").strip()
    if not base:
        return {"checked": False, "reason": "No channel connected."}

    types = cfg.get("content_types") or ["live"]
    key = _get_youtube_api_key()
    triggered = []

    if key and ch_id:
        for ctype in types:
            try:
                params = {
                    "part": "snippet",
                    "channelId": ch_id,
                    "order": "date",
                    "maxResults": 5,
                    "type": "video",
                    "key": key,
                }
                if ctype == "live":
                    params["eventType"] = "completed"
                elif ctype == "podcast":
                    params["q"] = "podcast"

                data = _yt_api_get("search", params)
                for item in data.get("items") or []:
                    vid = item.get("id", {}).get("videoId")
                    if not vid or is_processed(vid):
                        continue
                    mark_processed(vid)
                    video_url = f"https://www.youtube.com/watch?v={vid}"
                    title = item.get("snippet", {}).get("title") or "Highlight"
                    if _trigger_callback:
                        _trigger_callback(video_url, title, ctype)
                    triggered.append({"id": vid, "title": title, "type": ctype})
            except Exception:
                continue
    else:
        for ctype in types:
            suffix = TAB_MAP.get(ctype)
            if not suffix:
                continue
            try:
                _, _, entries = _fetch_tab_entries(base, suffix, limit=3)
            except Exception:
                continue
            for e in entries:
                vid = e.get("id")
                if not vid or is_processed(vid):
                    continue
                if e.get("live_status") == "is_live":
                    continue
                mark_processed(vid)
                video_url = f"https://www.youtube.com/watch?v={vid}"
                title = e.get("title") or "Highlight"
                if _trigger_callback:
                    _trigger_callback(video_url, title, ctype)
                triggered.append({"id": vid, "title": title, "type": ctype})

    now = int(time.time())
    status_msg = (
        f"Started {len(triggered)} new clip job(s)"
        if triggered
        else "Up to date · No new videos"
    )
    update_config({"last_checked": now, "last_status": status_msg})
    return {"checked": True, "triggered": triggered, "status": status_msg}


def _loop():
    while True:
        try:
            cfg = load_config()
            if cfg.get("auto_enabled") and cfg.get("channel_url"):
                check_channel_once()
        except Exception:
            pass
        time.sleep(180)


def start_watcher(on_new_video):
    global _watcher_started, _trigger_callback
    _trigger_callback = on_new_video
    if not _watcher_started:
        _watcher_started = True
        t = threading.Thread(target=_loop, daemon=True)
        t.start()
