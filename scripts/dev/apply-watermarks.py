"""
批量为角色立绘、皮肤立绘、Q 版模型图与皮肤模型图添加「深渊之歌」水印（方案二）。

定位规则（按非透明像素边界框与实体覆盖率自动贴合，避免写死画布比例压在人物胸口/面部，同时避免落进透明空白区）：
  - 立绘（chara-l）：在主体下半身安全带（y∈[56%,100%]，避开脸与胸口）用 2D 前缀和滑动扫描，硬性要求与实体像素咬合≥75%（主干极细时取最高值 92%），再优先靠下与居中偏右落点（opacity=0.38）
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
    opacity=0.38,
    rotate=0.0,
    anchor="portrait-smart-lower",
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


def _build_integral(mask_bin: Image.Image) -> tuple[list[int], int]:
    w, h = mask_bin.size
    raw = mask_bin.tobytes()
    stride = w + 1
    integ = [0] * ((h + 1) * stride)
    for y in range(h):
        row_off = y * w
        cur_off = (y + 1) * stride
        prev_off = y * stride
        row_sum = 0
        for x in range(w):
            if raw[row_off + x] > 0:
                row_sum += 1
            integ[cur_off + x + 1] = integ[prev_off + x + 1] + row_sum
    return integ, stride


def _rect_sum(integ: list[int], stride: int, x1: int, y1: int, x2: int, y2: int) -> int:
    return (
        integ[y2 * stride + x2]
        - integ[y1 * stride + x2]
        - integ[y2 * stride + x1]
        + integ[y1 * stride + x1]
    )


def _find_smart_lower_anchor(
    alpha: Image.Image,
    target_w: int,
    target_h: int,
) -> tuple[int, int]:
    w, h = alpha.size
    # alpha > 28 过滤极淡孤立杂线（如原图边缘残留 8~25 的半透明像素）
    mask_bin = alpha.point(lambda v: 255 if v > 28 else 0)
    bbox = mask_bin.getbbox() or (0, 0, w, h)
    bx1, by1, bx2, by2 = bbox
    bw, bh = max(1, bx2 - bx1), max(1, by2 - by1)

    integ, stride = _build_integral(mask_bin)
    area = max(1, target_w * target_h)

    # 下半身安全带：从主体高度 56% 到底边，硬性避开脸部与胸口
    y_min = max(8, int(by1 + bh * 0.56))
    y_max = min(h - target_h - 8, by2 - int(target_h * 0.5))
    if y_max < y_min:
        y_min = max(8, h - target_h - 8)
        y_max = y_min
    x_min = max(8, bx1)
    x_max = min(w - target_w - 8, bx2 - target_w)
    if x_max < x_min:
        x_min = max(8, (w - target_w) // 2)
        x_max = x_min

    cx_pref = (bx1 + bx2) / 2.0 + bw * 0.04
    step = max(6, min(14, target_w // 18))

    candidates: list[tuple[int, int, float]] = []
    max_cov = 0.0
    for y in range(y_min, y_max + 1, step):
        for x in range(x_min, x_max + 1, step):
            cov = _rect_sum(integ, stride, x, y, x + target_w, y + target_h) / area
            if cov > max_cov:
                max_cov = cov
            candidates.append((x, y, cov))

    threshold = min(0.75, max_cov * 0.92) if max_cov > 0 else 0.0
    best_pos = (x_min, y_max)
    best_score = -1e9
    for x, y, cov in candidates:
        if cov < threshold:
            continue
        y_norm = (y - y_min) / max(1, y_max - y_min)
        cx_dist = abs((x + target_w / 2.0) - cx_pref) / max(1.0, bw)
        score = cov * 1.4 + y_norm * 0.85 - cx_dist * 0.35
        if score > best_score:
            best_score = score
            best_pos = (x, y)
    return best_pos


def apply_watermark(
    bg: Image.Image,
    logo_img: Image.Image,
    *,
    width_ratio: float = 0.26,
    max_canvas_ratio: float = 0.22,
    min_px: int = 96,
    opacity: float = 0.38,
    rotate: float = 0.0,
    anchor: str = "portrait-smart-lower",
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
        paste_x, paste_y = _find_smart_lower_anchor(alpha, logo.width, logo.height)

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
