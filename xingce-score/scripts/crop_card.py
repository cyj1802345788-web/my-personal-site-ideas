"""答题卡照片切块放大，方便逐块识别。

1) 先画坐标网格，用来读出答题区的位置：
    python scripts/crop_card.py grid <照片> [--step 100]

2) 按答题区切块（每块之间有重叠，题号印在卡上，重叠不会造成错位）：
    python scripts/crop_card.py crop <照片> --box x0,y0,x1,y1 [--rows 7 --cols 2]
    python scripts/crop_card.py crop <照片> --quad 左上x,y,右上x,y,右下x,y,左下x,y
   --quad 用于拍歪的照片，会先把四个角拉正成矩形再切。

输出默认放在 work/crops/<照片名>/ 下。
"""
import argparse
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parent.parent


def out_dir(img_path, given):
    d = Path(given) if given else ROOT / "work" / "crops" / Path(img_path).stem
    d.mkdir(parents=True, exist_ok=True)
    return d


def nums(s, n):
    v = [float(x) for x in s.split(",")]
    if len(v) != n:
        sys.exit(f"[错误] 需要 {n} 个数，收到 {len(v)} 个：{s}")
    return v


def cmd_grid(args):
    img = ImageOps.exif_transpose(Image.open(args.image)).convert("RGB")
    draw = ImageDraw.Draw(img)
    w, h = img.size
    for x in range(0, w, args.step):
        draw.line([(x, 0), (x, h)], fill=(0, 120, 255), width=1)
        draw.text((x + 2, 2), str(x), fill=(0, 0, 255))
    for y in range(0, h, args.step):
        draw.line([(0, y), (w, y)], fill=(0, 120, 255), width=1)
        draw.text((2, y + 2), str(y), fill=(0, 0, 255))
    out = out_dir(args.image, args.out) / "grid.png"
    img.save(out)
    print(f"尺寸 {w}x{h}，网格图：{out}")


def cmd_crop(args):
    img = ImageOps.exif_transpose(Image.open(args.image)).convert("RGB")
    if args.quad:
        ul_x, ul_y, ur_x, ur_y, lr_x, lr_y, ll_x, ll_y = nums(args.quad, 8)
        w = int(max(ur_x - ul_x, lr_x - ll_x))
        h = int(max(ll_y - ul_y, lr_y - ur_y))
        # PIL 的 QUAD 顺序：左上、左下、右下、右上
        area = img.transform((w, h), Image.QUAD,
                             (ul_x, ul_y, ll_x, ll_y, lr_x, lr_y, ur_x, ur_y),
                             Image.BICUBIC)
    elif args.box:
        area = img.crop(tuple(int(v) for v in nums(args.box, 4)))
    else:
        area = img

    d = out_dir(args.image, args.out)
    area.save(d / "area.png")
    w, h = area.size
    bw, bh = w / args.cols, h / args.rows
    ox, oy = bw * args.overlap, bh * args.overlap
    files = []
    for r in range(args.rows):
        for c in range(args.cols):
            box = (max(0, int(c * bw - ox)), max(0, int(r * bh - oy)),
                   min(w, int((c + 1) * bw + ox)), min(h, int((r + 1) * bh + oy)))
            piece = area.crop(box)
            piece = piece.resize((piece.width * args.scale, piece.height * args.scale),
                                 Image.LANCZOS)
            f = d / f"block_r{r + 1}_c{c + 1}.png"
            piece.save(f)
            files.append(f)
    print(f"答题区 {w}x{h}，切成 {args.rows}x{args.cols} 块：")
    for f in files:
        print(f"  {f}")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="答题卡切块")
    sub = ap.add_subparsers(dest="cmd", required=True)

    g = sub.add_parser("grid")
    g.add_argument("image")
    g.add_argument("--step", type=int, default=100)
    g.add_argument("--out")

    c = sub.add_parser("crop")
    c.add_argument("image")
    c.add_argument("--box", help="x0,y0,x1,y1")
    c.add_argument("--quad", help="左上x,y,右上x,y,右下x,y,左下x,y")
    c.add_argument("--rows", type=int, default=7)
    c.add_argument("--cols", type=int, default=2)
    # 横版题号在块顶部，重叠太小会切掉题号行
    c.add_argument("--overlap", type=float, default=0.25)
    c.add_argument("--scale", type=int, default=2)
    c.add_argument("--out")

    args = ap.parse_args()
    {"grid": cmd_grid, "crop": cmd_crop}[args.cmd](args)


if __name__ == "__main__":
    main()
