"""
批量为角色立绘、皮肤立绘、Q 版模型图与皮肤模型图添加「深渊之歌」水印（方案二）。

定位规则（按非透明像素边界框 alpha bbox 自动贴合，避免写死画布比例压在人物胸口/面部）：
  - 立绘（chara-l）：取主体底部 30% 切片右缘，水平 0° 轻压底座/裙摆右下边缘（width<=22%画布，opacity=0.36）
  - 模型（chara-q / skin-models）：取主体底部 25% 脚底切片中心（避开侧伸长尾巴/武器），水平 0° 轻压脚底阴影边缘（width<=27%画布，opacity=0.34）

干净无水印原图来源：
  - chara-l：E:/Desktop/html/myrzg/游戏数据/图片资源/单图/texture/chara/l
  - chara-q / skin-models / logo.png：E:/Desktop/html/myrzg/vue-myrzg备份-资源/clean-originals-no-watermark/

用法：
  python scripts/dev/apply-watermarks.py --all
  python scripts/dev/apply-watermarks.py --target chara-l
  python scripts/dev/apply-watermarks.py --target chara-q
  python scripts/dev/apply-watermarks.py --target skin-models
"""
import argparse
import shutil
from pathlib import Path
from PIL import Image

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
DATA_ROOT = Path(r"E:/Desktop/html/myrzg/游戏数据")
CLEAN_ARCHIVE_ROOT = Path(r"E:/Desktop/html/myrzg/vue-myrzg备份-资源/clean-originals-no-watermark")
LOGO_CANDIDATES = [
    CLEAN_ARCHIVE_ROOT / "logo.png",
    PROJECT_ROOT / "public/ui/logo.webp",
]

RAW_CHARA_L_DIR = DATA_ROOT / "图片资源/单图/texture/chara/l"
RAW_CHARA_Q_DIR = CLEAN_ARCHIVE_ROOT / "chara-Q"
RAW_SKIN_MODELS_DIR = CLEAN_ARCHIVE_ROOT / "skin-models"

DST_CHARA_L_DIR = PROJECT_ROOT / "public/images/chara/l"
DST_CHARA_Q_DIR = PROJECT_ROOT / "public/images/chara/Q"
DST_SKIN_MODELS_DIR = PROJECT_ROOT / "public/images/skin-models"

PORTRAIT_PRESET = dict(
    width_ratio=0.26,
    max_canvas_ratio=0.22,
    min_px=96,
    opacity=0.36,
    rotate=0.0,
    anchor="portrait-bottom-right",
)

MODEL_PRESET = dict(
    width_ratio=0.40,
    max_canvas_ratio=0.27,
    min_px=100,
    opacity=0.34,
    rotate=0.0,
    anchor="model-feet",
)


def load_trimmed_logo() -> tuple[Image.Image, Path]:
    for candidate in LOGO_CANDIDATES:
        if candidate.is_file():
            raw = Image.open(candidate).convert("RGBA")
            bbox = raw.getbbox()
            return (raw.crop(bbox) if bbox else raw), candidate
    raise FileNotFoundError(f"Logo 不存在，已检查: {[str(p) for p in LOGO_CANDIDATES]}")


def apply_watermark(
    bg: Image.Image,
    logo_img: Image.Image,
    *,
    width_ratio: float = 0.26,
    max_canvas_ratio: float = 0.22,
    min_px: int = 96,
    opacity: float = 0.36,
    rotate: float = 0.0,
    anchor: str = "portrait-bottom-right",
) -> Image.Image:
    w, h = bg.size
    alpha = bg.getchannel("A")
    mask_bin = alpha.point(lambda v: 255 if v > 16 else 0)
    bbox = mask_bin.getbbox() or (0, 0, w, h)
    bx1, by1, bx2, by2 = bbox
    bw, bh = max(1, bx2 - bx1), max(1, by2 - by1)

    target_w = int(min(bw * width_ratio, w * max_canvas_ratio))
    target_w = max(min_px, min(target_w, bw))
    aspect = logo_img.height / max(1, logo_img.width)
    target_h = max(1, int(target_w * aspect))

    logo = logo_img.resize((target_w, target_h), Image.Resampling.LANCZOS)
    if rotate:
        logo = logo.rotate(rotate, resample=Image.Resampling.BICUBIC, expand=True)

    r, g, b, a = logo.split()
    a = a.point(lambda v: int(v * opacity))
    logo.putalpha(a)

    if anchor == "model-feet":
        slice_top = int(by1 + bh * 0.75)
        foot_mask = mask_bin.crop((0, slice_top, w, by2))
        fb = foot_mask.getbbox()
        foot_cx = ((fb[0] + fb[2]) / 2) if fb else ((bx1 + bx2) / 2)
        paste_x = int(foot_cx - logo.width * 0.5)
        paste_y = int(by2 - logo.height * 0.88)
    else:
        slice_top = int(by1 + bh * 0.70)
        base_mask = mask_bin.crop((0, slice_top, w, by2))
        bb = base_mask.getbbox()
        rx = bb[2] if bb else bx2
        paste_x = int(rx - logo.width * 1.05)
        paste_y = int(by2 - logo.height * 1.12)

    paste_x = max(8, min(paste_x, w - logo.width - 8))
    paste_y = max(8, min(paste_y, h - logo.height - 8))

    bg.paste(logo, (paste_x, paste_y), mask=logo)
    return bg


def save_webp(img: Image.Image, path: Path) -> None:
    img.save(path, "WEBP", quality=95, method=4)


def find_clean_file(src_dir: Path, stem: str) -> Path | None:
    for ext in (".png", ".webp"):
        p = src_dir / f"{stem}{ext}"
        if p.is_file():
            return p
    return None


def process_chara_l(logo_img: Image.Image, dry_run: bool = False) -> None:
    print("\n=== 处理角色立绘与皮肤立绘 (chara/l) ===")
    print(f"  干净源目录: {RAW_CHARA_L_DIR}")
    print(f"  目标目录: {DST_CHARA_L_DIR}")

    if not RAW_CHARA_L_DIR.is_dir():
        raise RuntimeError(f"干净源目录不存在: {RAW_CHARA_L_DIR}")

    raw_files = sorted(RAW_CHARA_L_DIR.glob("*.png"))
    print(f"  待处理干净源图片: {len(raw_files)} 张")

    ok = 0
    for raw_p in raw_files:
        dst_p = DST_CHARA_L_DIR / f"{raw_p.stem}.webp"
        if not dry_run:
            with Image.open(raw_p) as im:
                bg = im.convert("RGBA")
            apply_watermark(bg, logo_img, **PORTRAIT_PRESET)
            save_webp(bg, dst_p)
        ok += 1

    if not dry_run:
        for alias, orig in [("chara005a.webp", "chara005_a.webp"), ("chara036a.webp", "chara036_a.webp")]:
            orig_p = DST_CHARA_L_DIR / orig
            alias_p = DST_CHARA_L_DIR / alias
            if orig_p.exists():
                shutil.copyfile(orig_p, alias_p)
                print(f"  同步别名: {alias} <- {orig}")

    print(f"  chara/l 完成: {ok} 张（含别名共 {len(list(DST_CHARA_L_DIR.glob('*.webp')))} 张）")


def process_chara_q(logo_img: Image.Image, dry_run: bool = False) -> None:
    print("\n=== 处理角色 Q 版模型图 (chara/Q) ===")
    print(f"  干净源目录: {RAW_CHARA_Q_DIR}")
    print(f"  目标目录: {DST_CHARA_Q_DIR}")

    if not RAW_CHARA_Q_DIR.is_dir():
        raise RuntimeError(f"干净源目录不存在: {RAW_CHARA_Q_DIR}")

    existing_targets = sorted(p for p in DST_CHARA_Q_DIR.glob("*.webp") if p.is_file())
    print(f"  待更新模型图: {len(existing_targets)} 张")

    missing = []
    ok = 0
    for dst_p in existing_targets:
        src_p = find_clean_file(RAW_CHARA_Q_DIR, dst_p.stem)
        if not src_p:
            missing.append(dst_p.stem)
            continue
        if not dry_run:
            with Image.open(src_p) as im:
                bg = im.convert("RGBA")
            apply_watermark(bg, logo_img, **MODEL_PRESET)
            save_webp(bg, dst_p)
        ok += 1

    if missing:
        raise RuntimeError(f"缺少干净 chara/Q 原图: {missing}")
    print(f"  chara/Q 完成: {ok} 张")


def process_skin_models(logo_img: Image.Image, dry_run: bool = False) -> None:
    print("\n=== 处理皮肤模型图 (skin-models) ===")
    print(f"  干净源目录: {RAW_SKIN_MODELS_DIR}")
    print(f"  目标目录: {DST_SKIN_MODELS_DIR}")

    if not RAW_SKIN_MODELS_DIR.is_dir():
        raise RuntimeError(f"干净源目录不存在: {RAW_SKIN_MODELS_DIR}")

    existing_targets = sorted(p for p in DST_SKIN_MODELS_DIR.glob("*.webp") if p.is_file())
    print(f"  待更新模型图: {len(existing_targets)} 张")

    missing = []
    ok = 0
    for dst_p in existing_targets:
        src_p = find_clean_file(RAW_SKIN_MODELS_DIR, dst_p.stem)
        if not src_p:
            missing.append(dst_p.stem)
            continue
        if not dry_run:
            with Image.open(src_p) as im:
                bg = im.convert("RGBA")
            apply_watermark(bg, logo_img, **MODEL_PRESET)
            save_webp(bg, dst_p)
        ok += 1

    if missing:
        raise RuntimeError(f"缺少干净 skin-models 原图: {missing}")
    print(f"  skin-models 完成: {ok} 张")


def main() -> None:
    parser = argparse.ArgumentParser(description="批量为角色立绘、皮肤与模型打水印（方案二）")
    parser.add_argument("--all", action="store_true", help="处理所有（chara-l, chara-q, skin-models）")
    parser.add_argument("--target", choices=["chara-l", "chara-q", "skin-models"], help="指定处理目标")
    parser.add_argument("--dry-run", action="store_true", help="只预览不写盘")
    args = parser.parse_args()

    if not args.all and not args.target:
        parser.print_help()
        return

    logo_img, logo_path = load_trimmed_logo()
    print(f"使用水印 Logo: {logo_path} (裁剪后尺寸 {logo_img.size})")

    if args.all or args.target == "chara-l":
        process_chara_l(logo_img, dry_run=args.dry_run)

    if args.all or args.target == "chara-q":
        process_chara_q(logo_img, dry_run=args.dry_run)

    if args.all or args.target == "skin-models":
        process_skin_models(logo_img, dry_run=args.dry_run)

    print("\n[SUCCESS] 全部水印处理完成！")


if __name__ == "__main__":
    main()
