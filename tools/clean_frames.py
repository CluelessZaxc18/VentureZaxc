"""Remove leftover white / near-white background from attack frames.

Pixel data is only ever made transparent: no redraw, resize, recolor,
rotation or smoothing. Originals are never modified; results go to
frames_clean/ next to the source frames.
"""

import json
import os
import shutil
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageFont

SRC_DIR = os.path.join("Characters Assets", "NEW Weapon NA")
OUT_DIR = os.path.join(SRC_DIR, "frames_clean")

# Every channel at or above this counts as "near white" (background halo).
WHITE_LOOSE = 235
# Max channel spread still considered unsaturated (white/grey, not colour).
MAX_CHROMA_LOOSE = 25
# Stricter set used for enclosed pockets.
WHITE_TIGHT = 245
MAX_CHROMA_TIGHT = 18
# Minimum area of an enclosed near-white pocket worth removing.
POCKET_MIN_AREA = 30
# Upper bound: anything bigger is the white core of a slash arc, not a gap.
POCKET_MAX_AREA = 400
# A pocket bounded by this much blue (effect/energy) is slash art, never a gap.
MAX_BLUE_RING_SHARE = 0.35
# Padding kept around the sprite when re-cropping.
PAD = 2
# Halo passes: at least 1, at most this many, stopping as soon as stable.
HALO_PASSES_MIN = 1
HALO_PASSES_MAX = 6
# Near-white blobs at least this big are slash-arc fill and are protected
# from halo peeling, so energy strokes keep their white core.
PROTECT_AREA = 400
# Frame is flagged when more than this share of its opaque pixels disappears.
DAMAGE_FRACTION = 0.15

FONT_PATH = "C:/Windows/Fonts/segoeui.ttf"


def load_font(size):
    for path in (FONT_PATH, "C:/Windows/Fonts/arial.ttf"):
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                pass
    return ImageFont.load_default()


def near_white(rgb, lo, max_chroma):
    mn = rgb.min(axis=2)
    mx = rgb.max(axis=2)
    return (mn >= lo) & ((mx - mn) <= max_chroma)


def opaque_mask(alpha):
    return alpha > 0


def border_connected(mask):
    """Pixels of `mask` connected to the frame border (4-connectivity)."""
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    dq = deque()
    for x in range(w):
        for y in (0, h - 1):
            if mask[y, x] and not seen[y, x]:
                seen[y, x] = True
                dq.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if mask[y, x] and not seen[y, x]:
                seen[y, x] = True
                dq.append((y, x))
    while dq:
        y, x = dq.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                dq.append((ny, nx))
    return seen


def label_components(mask, diag=False):
    """Connected components via BFS; returns list of coordinate arrays."""
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    steps = [(0, 1), (0, -1), (1, 0), (-1, 0)]
    if diag:
        steps += [(1, 1), (1, -1), (-1, 1), (-1, -1)]
    comps = []
    for sy in range(h):
        for sx in range(w):
            if not mask[sy, sx] or seen[sy, sx]:
                continue
            seen[sy, sx] = True
            dq = deque([(sy, sx)])
            pts = []
            while dq:
                y, x = dq.popleft()
                pts.append((y, x))
                for ny, nx in ((y + dy, x + dx) for dy, dx in steps):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        dq.append((ny, nx))
            comps.append(np.array(pts))
    return comps


def touches_border(pts, h, w):
    return bool((pts[:, 0] == 0).any() or (pts[:, 0] == h - 1).any()
                or (pts[:, 1] == 0).any() or (pts[:, 1] == w - 1).any())


def dilate(mask):
    out = mask.copy()
    out[1:, :] |= mask[:-1, :]
    out[:-1, :] |= mask[1:, :]
    out[:, 1:] |= mask[:, :-1]
    out[:, :-1] |= mask[:, 1:]
    return out


def sample_background(rgba):
    """Background colour estimate from the four corners."""
    corners = [rgba[0, 0], rgba[0, -1], rgba[-1, 0], rgba[-1, -1]]
    visible = [c for c in corners if c[3] > 0]
    if not visible:
        return None
    return [int(round(float(np.median([c[i] for c in visible]))))
            for i in range(3)]


def halo_count(rgba):
    rgb = rgba[:, :, :3].astype(np.int16)
    alpha = rgba[:, :, 3]
    transparent = alpha == 0
    hw = near_white(rgb, WHITE_LOOSE, MAX_CHROMA_LOOSE)
    return int((hw & ~transparent & dilate(transparent)).sum())


def process(name, entry):
    path = os.path.join(SRC_DIR, name)
    original = Image.open(path)
    rgba = np.array(original.convert("RGBA"))
    h, w = rgba.shape[:2]
    rgb = rgba[:, :, :3].astype(np.int16)
    alpha = rgba[:, :, 3].copy()

    bg = sample_background(rgba)
    src_opaque = opaque_mask(alpha)
    src_opaque_count = int(src_opaque.sum())
    before_halo = halo_count(rgba)

    loose = near_white(rgb, WHITE_LOOSE, MAX_CHROMA_LOOSE) & src_opaque
    tight = near_white(rgb, WHITE_TIGHT, MAX_CHROMA_TIGHT) & src_opaque

    remove = np.zeros((h, w), dtype=bool)

    # Large near-white blobs are the white core of slash arcs: never touch.
    protected = np.zeros((h, w), dtype=bool)
    for pts in label_components(loose, diag=True):
        if len(pts) >= PROTECT_AREA:
            protected[pts[:, 0], pts[:, 1]] = True

    # 1. Flood the border through transparent-or-near-white pixels, then drop
    #    only the near-white part of that region.
    bridge = loose | (alpha < 255)
    outside = border_connected(bridge)
    remove |= loose & outside & ~protected

    # 2. Enclosed near-white pockets (gaps between arm and weapon, etc.).
    #    Only pockets fully surrounded by sprite pixels are candidates; big
    #    or blue-rimmed ones are the filled core of a slash arc and are kept.
    blue = ((rgb[:, :, 2] - rgb[:, :, 0]) >= 40) & (rgb[:, :, 2] > 100)
    pockets = []
    kept_arcs = 0
    for pts in label_components(tight & ~outside & ~protected):
        area = len(pts)
        if area < POCKET_MIN_AREA:
            continue
        if touches_border(pts, h, w):
            continue
        y0, x0 = pts.min(axis=0)
        y1, x1 = pts.max(axis=0)
        box = tight[y0:y1 + 1, x0:x1 + 1]
        if area / float((y1 - y0 + 1) * (x1 - x0 + 1)) < 0.25:
            continue  # thin sliver: likely art, not a gap
        if area > POCKET_MAX_AREA:
            kept_arcs += 1
            continue
        pocket = np.zeros((h, w), dtype=bool)
        pocket[pts[:, 0], pts[:, 1]] = True
        ring = dilate(pocket) & ~pocket & src_opaque
        ring_n = int(ring.sum())
        if ring_n and (int((ring & blue).sum()) / ring_n) > MAX_BLUE_RING_SHARE:
            kept_arcs += 1
            continue
        pockets.append(area)
        remove[pts[:, 0], pts[:, 1]] = True

    # 3. Halo passes: near-white pixels touching transparency. Alpha is
    #    updated between passes so newly exposed edges get cleaned too;
    #    loops until stable (or the cap) so no fringe is left behind.
    work_alpha = alpha.copy()
    work_alpha[remove] = 0
    halo_passes = 0
    for _ in range(HALO_PASSES_MAX):
        step = loose & ~protected & dilate(work_alpha == 0) & src_opaque
        step &= ~remove
        if not step.any():
            break
        remove |= step
        work_alpha[step] = 0
        halo_passes += 1

    changed = int((remove & src_opaque).sum())
    removed_pct = (100.0 * changed / src_opaque_count) if src_opaque_count else 0.0
    flagged = removed_pct > DAMAGE_FRACTION * 100

    new_alpha = alpha.copy()
    new_alpha[remove] = 0
    cleaned = rgba.copy()
    cleaned[:, :, 3] = new_alpha

    # 4. Re-crop to the tight bbox + padding, then transform the anchors.
    ys, xs = np.nonzero(new_alpha > 0)
    if len(ys) == 0:
        raise SystemExit(f"{name}: everything removed, refusing to write")
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    cx0 = max(0, x0 - PAD)
    cy0 = max(0, y0 - PAD)
    cx1 = min(w - 1, x1 + PAD)
    cy1 = min(h - 1, y1 + PAD)
    crop_w, crop_h = cx1 - cx0 + 1, cy1 - cy0 + 1
    out_img = Image.fromarray(cleaned[cy0:cy1 + 1, cx0:cx1 + 1])

    # Anchor translation: the sprite keeps its place, the crop just moves.
    anchor = entry.get("anchor", {})
    old_cx = float(anchor.get("centerX", w / 2.0))
    old_feet = float(anchor.get("feetY", h - 1))
    new_cx = old_cx - cx0
    new_feet = old_feet - cy0
    new_cx = float(min(max(new_cx, 0.0), crop_w))
    new_feet = float(min(max(new_feet, 0.0), crop_h))

    clean_path = os.path.join(OUT_DIR, name)
    clean_bytes = out_img.convert("RGBA")
    clean_bytes.save(clean_path, "PNG", optimize=True)

    after_halo = halo_count(np.array(clean_bytes))
    already_clean = changed == 0 and (cx0, cy0, crop_w, crop_h) == (0, 0, w, h)

    return {
        "file_name": name,
        "weapon": entry.get("weapon"),
        "index": entry.get("index"),
        "status": "skipped-clean" if already_clean else "cleaned",
        "source_rect": entry.get("source_rect"),
        "source_frame_size": {"width": w, "height": h},
        "clean_crop_rect": {"x": cx0, "y": cy0, "width": crop_w, "height": crop_h},
        "cropped_size": {"width": crop_w, "height": crop_h},
        "anchor": {"centerX": round(new_cx, 3), "feetY": round(new_feet, 3)},
        "background_sample": bg,
        "opaque_pixels": src_opaque_count,
        "pixels_changed": changed,
        "removed_pct": round(removed_pct, 3),
        "enclosed_pockets": len(pockets),
        "enclosed_pocket_pixels": sum(pockets),
        "slash_arcs_kept": kept_arcs,
        "protected_arc_pixels": int(protected.sum()),
        "halo_passes": halo_passes,
        "flagged": flagged,
        "near_white_touching_alpha_before": before_halo,
        "near_white_touching_alpha_after": after_halo,
    }


def make_sheet(results, bg_rgb, label, path):
    font = load_font(13)
    title_font = load_font(18)
    tmp = Image.new("RGBA", (1, 1))
    draw = ImageDraw.Draw(tmp)
    cell_w = max(r["cropped_size"]["width"] for r in results) + 16
    cell_h = max(r["cropped_size"]["height"] for r in results) + 34
    cols = 8
    rows = (len(results) + cols - 1) // cols
    header = 28
    sheet = Image.new("RGB", (cols * cell_w, header + rows * cell_h), bg_rgb)
    sheet_draw = ImageDraw.Draw(sheet)
    sheet_draw.text((8, 5), label, font=title_font, fill=(255, 255, 255))
    for i, r in enumerate(results):
        img = Image.open(os.path.join(OUT_DIR, r["file_name"])).convert("RGBA")
        cw, ch = r["cropped_size"]["width"], r["cropped_size"]["height"]
        x = (i % cols) * cell_w + (cell_w - cw) // 2
        y = header + (i // cols) * cell_h + (cell_h - 22 - ch)
        sheet.paste(img, (x, y), img)
        sheet_draw.rectangle([x, y, x + cw - 1, y + ch - 1], outline=(90, 90, 90))
        sheet_draw.text(((i % cols) * cell_w + 6, header + (i // cols) * cell_h + cell_h - 18),
                        r["file_name"].replace(".png", ""), font=font, fill=(235, 235, 235))
    sheet.save(path, "PNG", optimize=True)


def main():
    if not os.path.isdir(SRC_DIR):
        raise SystemExit(f"missing folder: {SRC_DIR}")
    os.makedirs(OUT_DIR, exist_ok=True)
    with open(os.path.join(SRC_DIR, "frames.json"), encoding="utf-8") as fh:
        entries = json.load(fh)
    by_name = {e["file_name"]: e for e in entries}
    names = sorted(n for n in by_name if n.lower().endswith(".png"))

    results = [process(n, by_name[n]) for n in names]

    with open(os.path.join(OUT_DIR, "frames_clean.json"), "w", encoding="utf-8") as fh:
        json.dump(results, fh, indent=2)
        fh.write("\n")

    make_sheet(results, (43, 43, 43), "frames_clean on dark gray #2B2B2B",
               os.path.join(OUT_DIR, "contact_sheet_dark.png"))
    make_sheet(results, (255, 0, 255), "frames_clean on magenta #FF00FF",
               os.path.join(OUT_DIR, "contact_sheet_magenta.png"))

    lines = [
        "Attack frame white-background cleanup report",
        "===========================================",
        f"Frames processed: {len(results)}   folder: {OUT_DIR}",
        f"Rules: near-white min(RGB)>={WHITE_LOOSE}, chroma<={MAX_CHROMA_LOOSE}; "
        f"pockets min(RGB)>={WHITE_TIGHT} area {POCKET_MIN_AREA}-{POCKET_MAX_AREA}px "
        f"(larger/blue-rimmed = slash arc, kept); halo passes "
        f"{HALO_PASSES_MIN}-{HALO_PASSES_MAX} until stable; pad {PAD}px.",
        "Originals untouched; pixel values only made transparent (no recolor/resize).",
        "",
        f"{'frame':<22}{'changed':>8}{'opaque':>8}{'removed':>9}{'pockets':>8}"
        f"{'arcs_kept':>10}{'halo_pass':>10}{'halo_before':>12}"
        f"{'halo_after':>11}  status",
    ]
    total_changed = 0
    total_after = 0
    for r in results:
        total_changed += r["pixels_changed"]
        total_after += r["near_white_touching_alpha_after"]
        status = r["status"]
        if r["flagged"]:
            status += " FLAG>15%"
        lines.append(
            f"{r['file_name']:<22}{r['pixels_changed']:>8}{r['opaque_pixels']:>8}"
            f"{r['removed_pct']:>8.2f}%{r['enclosed_pocket_pixels']:>8}"
            f"{r['slash_arcs_kept']:>10}{r['halo_passes']:>10}"
            f"{r['near_white_touching_alpha_before']:>12}"
            f"{r['near_white_touching_alpha_after']:>11}  {status}"
        )
    flagged = [r["file_name"] for r in results if r["flagged"]]
    skipped = [r["file_name"] for r in results if r["status"] == "skipped-clean"]
    lines += [
        "",
        f"Total pixels made transparent: {total_changed}",
        f"Remaining near-white pixels touching transparency: {total_after} "
        f"(target ~0)",
        f"Frames flagged over {DAMAGE_FRACTION:.0%} removal: "
        f"{len(flagged)}" + (f" -> {', '.join(flagged)}" if flagged else ""),
        f"Frames already clean (skipped): {len(skipped)}"
        + (f" -> {', '.join(skipped)}" if skipped else ""),
        "",
        "Anchor note: centerX/feetY are the frames.json anchors translated by the",
        "new crop origin, so each sprite keeps its on-screen body centre and ground",
        "contact. source_rect is kept from frames.json for reference.",
        "",
        "Kept on purpose: the neutral light antialias rim (channels ~170-234) that",
        "already exists in the original art, all pixels inside slash arcs, and small",
        "light details such as eyes and blade highlights.",
    ]
    with open(os.path.join(OUT_DIR, "report_clean.txt"), "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")

    print("\n".join(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())
