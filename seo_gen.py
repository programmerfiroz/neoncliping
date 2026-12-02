import json
import os
import re
import urllib.request
from pathlib import Path


def _load_env_key(name: str) -> str:
    val = os.environ.get(name, "").strip()
    if val:
        return val
    env_file = Path(__file__).resolve().parent / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == name:
                return v.strip().strip('"').strip("'")
    return ""


def _fallback_seo(channel_name: str, video_title: str, transcript: str) -> dict:
    clean_words = [
        w.strip(".,!?\"'()[]{}")
        for w in (transcript or video_title).split()
        if len(w.strip(".,!?\"'()[]{}")) > 3
    ]
    unique_kw = []
    for w in clean_words:
        lw = w.lower()
        if lw not in unique_kw:
            unique_kw.append(lw)
        if len(unique_kw) >= 8:
            break

    base_title = (video_title or "Epic Highlight").strip()[:52]
    ch = (channel_name or "Creator").strip()
    title = f"{base_title} 🔥 #shorts"
    description = (
        f"{video_title or 'Best moment'} from {ch}!\n\n"
        f"{(transcript or '')[:180].strip()}\n\n"
        f"#shorts #viral #trending #{re.sub(r'[^a-zA-Z0-9]', '', ch).lower() or 'gaming'}"
    )
    tags = [ch, "shorts", "viral", "highlights", "trending", "clips"] + unique_kw
    return {"title": title[:95], "description": description, "tags": tags[:15]}


def generate_seo(channel_name: str, video_title: str, transcript: str) -> dict:
    """Generate SEO-friendly viral Title, Description, and Tags for a clip."""
    api_key = _load_env_key("GEMINI_API_KEY")
    if not api_key:
        return _fallback_seo(channel_name, video_title, transcript)

    prompt = (
        "You are a YouTube Shorts viral SEO expert.\n"
        f"Channel Name: {channel_name or 'Creator'}\n"
        f"Original Video Title: {video_title or 'Stream Highlight'}\n"
        f"Clip Transcript: {(transcript or '')[:600]}\n\n"
        "Return ONLY valid JSON with keys:\n"
        '- "title": catchy, curiosity-driven YouTube Shorts title under 65 chars with 1-2 relevant hashtags\n'
        '- "description": engaging 2-3 line SEO description with keywords and 4-5 hashtags\n'
        '- "tags": array of 12 high-search-volume SEO tags (strings)\n'
    )

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
    payload = json.dumps({
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json"},
    }).encode("utf-8")

    try:
        req = urllib.request.Request(
            url,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(text)
        return {
            "title": str(parsed.get("title") or "")[:95],
            "description": str(parsed.get("description") or ""),
            "tags": [str(t) for t in (parsed.get("tags") or [])][:15],
        }
    except Exception:
        return _fallback_seo(channel_name, video_title, transcript)
