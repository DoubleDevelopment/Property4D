"""Makes the museum's sound with ElevenLabs: the hall ambience, the UI cues and one audio-guide narration per listing.

    ELEVENLABS_API_KEY=... python tools/make_museum_audio.py            # everything missing
    ELEVENLABS_API_KEY=... python tools/make_museum_audio.py --only sfx  # just the hall + cues
    ELEVENLABS_API_KEY=... python tools/make_museum_audio.py --only guide --ids prop-007

Writes src/assets/sound/*.mp3 and src/assets/guide/<id>.mp3, skipping files that already exist (--force remakes).
The key is read from the environment only and never printed. Listings are parsed from the seed data in
src/app/core/services/property.service.ts, so a new seed listing just needs a re-run.
"""
from __future__ import annotations

import argparse
import os
import re
import sys
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
SOUND = ROOT / "src" / "assets" / "sound"
GUIDE = ROOT / "src" / "assets" / "guide"
SEED = ROOT / "src" / "app" / "core" / "services" / "property.service.ts"
API = "https://api.elevenlabs.io/v1"

# The curator: Sizwe, a crisp South African narrator from the ElevenLabs library.
VOICE_ID = "qp5KnBkVXn1iOyKYgIDA"
VOICE_MODEL = "eleven_multilingual_v2"
VOICE_SETTINGS = {"stability": 0.62, "similarity_boost": 0.8, "style": 0.18, "use_speaker_boost": True}

SFX = {
    "hall": dict(text=("Quiet modern art museum gallery at night, vast stone hall with soft natural reverb, very distant muffled "
                       "footsteps on polished floor, faint air handling hush, calm and spacious, no voices, no music"),
                 duration_seconds=22, loop=True, prompt_influence=0.5),
    "tink": dict(text="A single delicate tap on a fine porcelain teacup with a fingernail, tiny bright ceramic tink, very short, clean and dry, no room echo",
                 duration_seconds=0.5, prompt_influence=0.7),
    "chime": dict(text="One soft gold singing-bowl chime, warm and elegant, gentle attack, short shimmering tail, very clean",
                  duration_seconds=1.8, prompt_influence=0.6),
    "sweep": dict(text="Soft airy shimmer swell with a faint crackle of ceramic glaze, elegant transition, quiet and short",
                  duration_seconds=1.2, prompt_influence=0.55),
}


def key() -> str:
    k = (os.getenv("ELEVENLABS_API_KEY") or "").strip()
    if not k:
        sys.exit("Set ELEVENLABS_API_KEY in the environment.")
    return k


def make_sfx(name: str, force: bool) -> None:
    out = SOUND / f"{name}.mp3"
    if out.exists() and not force:
        print(f"  sound/{name}.mp3 exists"); return
    body = {"model_id": "eleven_text_to_sound_v2", **SFX[name]}
    with httpx.Client(timeout=180) as c:
        r = c.post(f"{API}/sound-generation", json=body, headers={"xi-api-key": key(), "accept": "audio/mpeg"})
        if r.status_code == 422:  # older API: no loop / model choice
            body = {k: v for k, v in body.items() if k not in ("loop", "model_id")}
            r = c.post(f"{API}/sound-generation", json=body, headers={"xi-api-key": key(), "accept": "audio/mpeg"})
    if r.status_code != 200:
        print(f"  sound/{name}: ElevenLabs said {r.status_code} {r.text[:160]}"); return
    SOUND.mkdir(parents=True, exist_ok=True)
    out.write_bytes(r.content)
    print(f"  sound/{name}.mp3  {len(r.content) // 1024} KB")


# ---------- the audio guide ----------
def listings() -> list[dict]:
    src = SEED.read_text(encoding="utf-8")
    out = []
    for block in re.split(r"\n\s*\{\s*\n\s*id: ", src)[1:]:
        get = lambda pat: (m.group(1) if (m := re.search(pat, block, re.S)) else "")
        lid = get(r"^'([^']+)'")
        if not lid.startswith("prop-"):
            continue
        feats = dict(re.findall(r"\{ name: '([^']+)', value: '([^']*)' \}", block))
        out.append({
            "id": lid, "title": get(r"title: '([^']+)'"), "description": get(r"description: '((?:[^'\\]|\\.)*)'").replace("\\'", "'"),
            "address": get(r"address: '([^']+)'"), "city": get(r"city: '([^']+)'"), "province": get(r"province: '([^']+)'"),
            "price": int(get(r"price: (\d+)") or 0), "type": get(r"type: '([^']+)'"), "features": feats,
        })
    return out


def rand_words(p: int) -> str:
    if p >= 1_000_000:
        m = p / 1_000_000
        return f"{m:.2f}".rstrip("0").rstrip(".") + " million rand"  # 18.5, 4.25, 68
    return f"{round(p / 1000)} thousand rand"


def half(v: str) -> str:
    return v.replace(".5", " and a half") if v.endswith(".5") else v


def script(p: dict, n: int) -> str:
    f = p["features"]
    facts = []
    if f.get("Bedrooms"): facts.append(f"{half(f['Bedrooms'])} bedroom" + ("" if f["Bedrooms"] == "1" else "s"))
    if f.get("Bathrooms"): facts.append(f"{half(f['Bathrooms'])} bathroom" + ("" if f["Bathrooms"] == "1" else "s"))
    area = f.get("Floor Area") or f.get("Stand Size")
    if area: facts.append(area.replace("m2", "square metres").replace("m²", "square metres") + (" of floor" if f.get("Floor Area") else " of land"))
    if f.get("Hectares"): facts.append(f"{f['Hectares']} hectares")
    parts = [
        f"Number {n}. {p['title']}.",
        f"{p['address']}, {p['city']}, in {p['province']}." if p["address"] else f"{p['city']}, in {p['province']}.",
        p["description"],
    ]
    if facts:
        parts.append(("It offers " + ", ".join(facts[:-1]) + " and " + facts[-1] if len(facts) > 1 else "It offers " + facts[0]) + ".")
    parts.append(f"The asking price is {rand_words(p['price'])}.")
    parts.append("Take your time with it. When you're ready, the street around it is waiting on the globe.")
    return " ".join(parts)


def make_guide(p: dict, force: bool) -> int:
    out = GUIDE / f"{p['id']}.mp3"
    if out.exists() and not force:
        print(f"  guide/{p['id']}.mp3 exists"); return 0
    n = int(p["id"].split("-")[1])
    text = script(p, n)
    for attempt in range(4):
        with httpx.Client(timeout=120) as c:
            r = c.post(f"{API}/text-to-speech/{VOICE_ID}", params={"output_format": "mp3_44100_64"},
                       headers={"xi-api-key": key(), "accept": "audio/mpeg"},
                       json={"text": text, "model_id": VOICE_MODEL, "voice_settings": VOICE_SETTINGS})
        if r.status_code == 200:
            GUIDE.mkdir(parents=True, exist_ok=True)
            out.write_bytes(r.content)
            print(f"  guide/{p['id']}.mp3  {len(r.content) // 1024} KB  ({len(text)} chars)")
            return len(text)
        if r.status_code == 429 and attempt < 3:
            time.sleep(2 * (attempt + 1)); continue
        print(f"  guide/{p['id']}: ElevenLabs said {r.status_code} {r.text[:160]}"); return 0
    return 0


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["sfx", "guide"])
    ap.add_argument("--ids", nargs="*")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--dry", action="store_true", help="print the guide scripts, call nothing")
    a = ap.parse_args()
    if a.dry:
        for p in listings():
            if not a.ids or p["id"] in a.ids:
                print(p["id"], "|", script(p, int(p["id"].split("-")[1])))
        return
    if a.only in (None, "sfx"):
        print("Sound:")
        for name in SFX:
            make_sfx(name, a.force)
    if a.only in (None, "guide"):
        print("Audio guide:")
        chars = sum(make_guide(p, a.force) for p in listings() if not a.ids or p["id"] in a.ids)
        print(f"  {chars} characters narrated")


if __name__ == "__main__":
    main()
