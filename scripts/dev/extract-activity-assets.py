#!/usr/bin/env python3
"""
「活动汇总」图片整理与生成脚本（方案 B：实机截图优先 + 纯净官方底图兜底）。

规则：
  1. 严格对应当前 12 个在期活动 ID：
     sp1, largeOrder, newHero1, newHero3, battlePass, 7dayCheck,
     payDayCheck_newPlayer, battleRewardList, gachaHero, dailySupply,
     socialMedia, rechargeRebate
  2. 若 `scripts/dev/activity-shots/<activityId>.{png,jpg,jpeg,webp}` 存在，
     自动裁掉左侧游戏活动页签栏（前 21.7% 宽度），转存为 `public/images/activities/<activityId>.webp`。
  3. 其余暂未截图的活动，从 APK 资源直接导出纯净官方活动底图（不合成假 UI 格子/文字）。
  4. 自动清理 `public/images/activities/` 中多余的旧图文件，仅保留当前 12 张 `<activityId>.webp`。
"""

from pathlib import Path
from PIL import Image, ImageDraw
import UnityPy

ROOT = Path(__file__).resolve().parents[2]
ASSET_TEX_PATH = (
    ROOT.parent
    / "游戏数据"
    / "APK资源"
    / "AssetBundle"
    / "texture"
    / "uipanel"
    / "activitylistpanel"
    / "act_sp1_bg.asset"
)
SHOTS_DIR = ROOT / "scripts" / "dev" / "activity-shots"
OUT_DIR = ROOT / "public" / "images" / "activities"
SCRATCH_SHEET = Path(
    r"C:\Users\Drloud\.gemini\antigravity\brain\7c95dfa7-c6e2-467c-b921-9c8f96ee88bf\scratch\act_posters_check.png"
)

ACTIVE_IDS = [
    "sp1",
    "largeOrder",
    "newHero1",
    "newHero3",
    "battlePass",
    "7dayCheck",
    "payDayCheck_newPlayer",
    "battleRewardList",
    "gachaHero",
    "dailySupply",
    "socialMedia",
    "rechargeRebate",
]

CANVAS_W = 1680
CANVAS_H = 1000
CROP_VIEWPORT = (260, 0, 1680, 1000)
LEFT_SIDEBAR_RATIO = 0.217  # 908px 实机截图左侧 197px 为游戏导航页签条与徽章尖角
OUT_W = 1280


def load_textures():
    if not ASSET_TEX_PATH.exists():
        raise FileNotFoundError(f"Missing AssetBundle: {ASSET_TEX_PATH}")
    env_tex = UnityPy.load(str(ASSET_TEX_PATH))
    textures = {}
    for obj in env_tex.objects:
        if obj.type.name == "Texture2D":
            tex = obj.read()
            textures[tex.m_Name] = tex.image.convert("RGBA")
    return textures


def paste_center(canvas, overlay, px=0, py=0):
    cx = CANVAS_W / 2 + px
    cy = CANVAS_H / 2 - py
    left = round(cx - overlay.width / 2)
    top = round(cy - overlay.height / 2)
    tmp = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    tmp.paste(overlay, (left, top))
    return Image.alpha_composite(canvas, tmp)


def find_shot(act_id):
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = SHOTS_DIR / f"{act_id}{ext}"
        if p.exists():
            return p
    return None


def save_shot_webp(shot_path, out_path):
    im = Image.open(shot_path).convert("RGB")
    w, h = im.size
    crop_x = round(w * LEFT_SIDEBAR_RATIO)
    cropped = im.crop((crop_x, 0, w, h))
    if cropped.width > OUT_W:
        target_h = round(OUT_W * cropped.height / cropped.width)
        cropped = cropped.resize((OUT_W, target_h), Image.Resampling.LANCZOS)
    cropped.save(out_path, "WEBP", quality=88, method=6)
    return out_path, f"shot ({cropped.width}x{cropped.height})"


def save_bg_webp(img, out_path, crop_stage=False):
    work = img.crop(CROP_VIEWPORT) if crop_stage else img
    target_h = round(OUT_W * work.height / work.width)
    resized = work.resize((OUT_W, target_h), Image.Resampling.LANCZOS).convert("RGB")
    resized.save(out_path, "WEBP", quality=86, method=6)
    return out_path, f"bg ({OUT_W}x{target_h})"


def build_fallback_bg(act_id, textures):
    if act_id == "sp1":
        return textures["act_sp1_bg"], True
    if act_id == "largeOrder":
        return textures["act_order_bg001"], False
    if act_id == "payDayCheck_newPlayer":
        return textures["act_sign_bg001"], False
    if act_id == "battlePass":
        return textures["act_hd_001_bg"], False
    if act_id == "dailySupply":
        return textures["act_teatime_bg"], False
    if act_id in ("7dayCheck", "socialMedia"):
        return textures["act_7day_bg"], False
    if act_id == "rechargeRebate":
        return textures["act_czfl_bg"], False
    if act_id == "newHero1":
        return textures["gacha_bg_chara060"], False
    if act_id == "newHero3":
        return textures["gacha_bg_chara071"], False
    if act_id == "battleRewardList":
        canvas = paste_center(textures["act_hd_001_bg"].copy(), textures["act_hd_001"])
        return canvas, True
    if act_id == "gachaHero":
        canvas = paste_center(textures["act_gachagift_bg001"].copy(), textures["act_gachagift_botm"])
        return canvas, True
    raise KeyError(f"Unsupported activity id: {act_id}")


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    textures = load_textures()

    expected_names = {f"{act_id}.webp" for act_id in ACTIVE_IDS}
    removed = []
    for existing in OUT_DIR.iterdir():
        if existing.is_file() and existing.name not in expected_names:
            existing.unlink()
            removed.append(existing.name)

    results = []
    for act_id in ACTIVE_IDS:
        out_path = OUT_DIR / f"{act_id}.webp"
        shot = find_shot(act_id)
        if shot:
            results.append((act_id, *save_shot_webp(shot, out_path)))
        else:
            img, crop_stage = build_fallback_bg(act_id, textures)
            results.append((act_id, *save_bg_webp(img, out_path, crop_stage=crop_stage)))

    cols = 4
    tw, th = 360, 260
    rows = (len(results) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tw, rows * th), (28, 22, 17))
    draw = ImageDraw.Draw(sheet)
    for idx, (act_id, path, tag) in enumerate(results):
        r, c = divmod(idx, cols)
        x, y = c * tw, r * th
        thumb = Image.open(path).convert("RGB")
        thumb.thumbnail((tw - 12, th - 28))
        sheet.paste(thumb, (x + 6, y + 22))
        draw.rectangle([x, y, x + tw - 1, y + 20], fill=(0, 0, 0))
        draw.text((x + 6, y + 4), f"{act_id}: {tag}", fill=(255, 226, 130))

    SCRATCH_SHEET.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(SCRATCH_SHEET)
    print(f"Exported {len(results)} activity images to {OUT_DIR} (removed {len(removed)} stale files)")
    print(f"Verification sheet: {SCRATCH_SHEET}")


if __name__ == "__main__":
    main()
