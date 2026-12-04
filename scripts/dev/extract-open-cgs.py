#!/usr/bin/env python3
"""
从游戏 APK AssetBundle 中提取序章~第三章已开放的 13 组剧情 CG，压缩输出为 WebP。
严格跳过第四/五章剧透 CG（EVCG013~EVCG016）。
"""
import json
import os
import re
from pathlib import Path
from PIL import Image
import UnityPy

SPOILER_CG_PREFIXES = ("EVCG013", "EVCG014", "EVCG015", "EVCG016")

REPO_ROOT = Path(__file__).resolve().parents[2]
DATA_ROOT = Path(os.environ.get("MYRZG_DATA_DIR", str(REPO_ROOT.parent / "游戏数据")))
AB_DIR = DATA_ROOT / "APK资源" / "AssetBundle" / "texture" / "uipanel" / "pichandbookpanel"
FILE_CG_JSON = REPO_ROOT / "raw" / "fileCg.json"
OUT_DIR = REPO_ROOT / "public" / "images" / "cg"


def is_spoiler_cg(entry: dict) -> bool:
    cond = str(entry.get("unlockCondition", ""))
    imgs = [str(x) for x in entry.get("unlockImg", [])]
    return any(cond.startswith(p) or any(img.startswith(p) for img in imgs) for p in SPOILER_CG_PREFIXES)


def extract_textures_by_name(bundle_path: Path, wanted_names: set[str]) -> dict[str, Image.Image]:
    env = UnityPy.load(str(bundle_path))
    found: dict[str, Image.Image] = {}
    for obj in env.objects:
        if obj.type.name != "Texture2D":
            continue
        data = obj.read()
        key = str(getattr(data, "m_Name", "") or "").strip().lower()
        if key in wanted_names and key not in found:
            found[key] = data.image.convert("RGBA")
    return found


def save_resized_webp(img: Image.Image, out_path: Path, max_dim: int, quality: int) -> tuple[int, int]:
    w, h = img.size
    if max(w, h) > max_dim:
        scale = max_dim / float(max(w, h))
        new_size = (max(1, round(w * scale)), max(1, round(h * scale)))
        img = img.resize(new_size, Image.Resampling.LANCZOS)
    if img.mode == "RGBA":
        extrema = img.getextrema()
        if extrema[3][0] == 255:
            img = img.convert("RGB")
    img.save(out_path, format="WEBP", quality=quality, method=6)
    return img.size


def main() -> None:
    if not AB_DIR.is_dir():
        raise FileNotFoundError(f"未找到 CG 资源包目录: {AB_DIR}")
    if not FILE_CG_JSON.is_file():
        raise FileNotFoundError(f"未找到 fileCg.json: {FILE_CG_JSON}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    cg_list = json.loads(FILE_CG_JSON.read_text(encoding="utf-8")).get("cgFile", [])

    targets: dict[str, tuple[int, int]] = {}  # lower_base -> (max_dim, quality)
    open_groups = 0
    for entry in cg_list:
        if is_spoiler_cg(entry):
            continue
        open_groups += 1
        title_img = str(entry.get("titleImg", "")).strip()
        if title_img:
            lower = title_img.lower()
            targets[lower] = (640, 80)
            if lower.endswith("_girl"):
                targets[re.sub(r"_girl$", "_boy", lower)] = (640, 80)
        for img_name in entry.get("unlockImg", []):
            name = str(img_name or "").strip().lower()
            if not name:
                continue
            targets[name] = (1440, 82)
            if name.endswith("_girl"):
                targets[re.sub(r"_girl$", "_boy", name)] = (1440, 82)

    # 先从对应 .asset 精准查找同名 Texture2D（由于 Addressables 共享包结构，同包里可能已含多张）
    remaining = set(targets.keys())
    extracted: dict[str, Image.Image] = {}

    for base in sorted(targets.keys()):
        if base not in remaining:
            continue
        asset_path = AB_DIR / f"{base}.asset"
        if not asset_path.is_file():
            continue
        batch = extract_textures_by_name(asset_path, remaining)
        for k, img in batch.items():
            extracted[k] = img
            remaining.discard(k)
        if not remaining:
            break

    if remaining:
        raise RuntimeError(f"仍有开放 CG 纹理未匹配提取到: {sorted(remaining)}")

    written = 0
    total_bytes = 0
    for base, (max_dim, quality) in sorted(targets.items()):
        out_path = OUT_DIR / f"{base}.webp"
        out_w, out_h = save_resized_webp(extracted[base], out_path, max_dim=max_dim, quality=quality)
        written += 1
        size = out_path.stat().st_size
        total_bytes += size
        print(f"  ✓ {out_path.name} ({out_w}x{out_h} -> {size / 1024:.1f} KB)")

    print(f"\n提取完成：开放 {open_groups} 组 CG，输出 {written} 个 WebP 文件，总计 {total_bytes / (1024 * 1024):.2f} MB")


if __name__ == "__main__":
    main()
