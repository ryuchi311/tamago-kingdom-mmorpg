"""
Tamago Kingdom Online — Precision Sprite Extractor & Background Remover
Extracts transparent PNG sprites from:
  1. User's 8-job x 4-direction Tamago Character Reference Sheet
  2. Generated 2x2 NPC Sprite Sheet
  3. Generated 2x2 Monster Sprite Sheet
  4. Generated 3x2 World Environment Prop Sheet (when present)
Also generates a visual QA contact sheet on emerald grass so we can inspect every sprite!
"""

import os
import glob
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

BRAIN_DIR = r"C:\Users\ryuch\.gemini\antigravity\brain\92e20db1-f51d-42bd-a93f-947ea8eefdbc"
CHAR_REF_PATH = os.path.join(BRAIN_DIR, ".user_uploaded", "media_1796923888674_22e4b71f.jpg")
OUT_BASE = r"C:\MMORPG\client\public\assets"


def find_latest(pattern: str):
    matches = sorted(glob.glob(os.path.join(BRAIN_DIR, pattern)), key=os.path.getmtime)
    return matches[-1] if matches else None


def remove_white_bg_floodfill(im: Image.Image, thresh: int = 238, soft_band: int = 28) -> Image.Image:
    """Clean border flood-fill removal for pure-white sprite sheets with smooth anti-aliased alpha."""
    rgba = im.convert("RGBA")
    arr = np.array(rgba, dtype=np.int16)
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # A pixel is background-like if very bright and nearly neutral white
    min_c = np.minimum(np.minimum(r, g), b)
    max_c = np.maximum(np.maximum(r, g), b)
    chroma = max_c - min_c
    is_bg_candidate = (min_c >= thresh) & (chroma <= 24)

    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if is_bg_candidate[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg_candidate[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg_candidate[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg_candidate[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_candidate[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    # Also detect enclosed pure-white holes inside legs/handles (small regions touching bright neutral pixels surrounded by dark outlines? keep conservative!)
    # Only remove pure-white (#FCFCFC+) enclosed gaps that are very neutral and bright (min_c >= 249, chroma <= 8)
    # Wait: white bunnies (Lunatic) and white aprons (Kafra) have soft shaded white (~240-252), so DO NOT eat enclosed white!
    # Border flood-fill alone is way safer for white bunnies & white maid aprons!

    alpha = np.where(visited, 0, 255).astype(np.uint8)

    # Soft edge defringing: any opaque pixel adjacent to transparent that is bright neutral gets gradual alpha
    pad = np.pad(visited, 1, mode="constant", constant_values=True)
    near_bg = pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
    edge_mask = (~visited) & near_bg & (min_c >= thresh - soft_band) & (chroma <= 32)
    if np.any(edge_mask):
        # Smooth ramp from 0 at thresh to 255 at thresh - soft_band
        t = np.clip((thresh - min_c[edge_mask]) / float(soft_band), 0.0, 1.0)
        alpha[edge_mask] = (t * 255).astype(np.uint8)

    out = np.array(rgba, dtype=np.uint8)
    out[:, :, 3] = alpha
    return Image.fromarray(out, "RGBA")


def remove_graphpaper_bg(im: Image.Image) -> Image.Image:
    """
    Removes the pale blue graph paper + dashed grey horizontal guide lines from
    the user's character reference sheet without damaging white robes, halos, or silver armor.
    """
    rgba = im.convert("RGBA")
    arr = np.array(rgba, dtype=np.int16)
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    min_c = np.minimum(np.minimum(r, g), b)
    max_c = np.maximum(np.maximum(r, g), b)
    chroma = max_c - min_c

    # Graph paper & dashed guide lines are cool/neutral and bright:
    # Paper is around (235-255, 240-255, 245-255); grid lines (210-235, 222-242, 232-250);
    # Dashed horizontal guidelines are cool grey-blue around (165-215, 175-225, 185-235) with b >= r - 2
    is_paper = (min_c >= 208) & (b >= r - 6) & (chroma <= 34)
    is_dashed_guide = (min_c >= 165) & (max_c <= 235) & (b >= r - 3) & (chroma <= 26)
    is_bg_candidate = is_paper | is_dashed_guide

    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, 1, h - 1, h - 2):
            if 0 <= y < h and is_bg_candidate[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, 1, w - 1, w - 2):
            if 0 <= x < w and is_bg_candidate[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in (
            (cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1),
            (cy - 1, cx - 1), (cy - 1, cx + 1), (cy + 1, cx - 1), (cy + 1, cx + 1),
        ):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_candidate[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    # Also clear small enclosed cool-blue graph paper holes (e.g. between Crusader cape & spear)
    # Warm white/cream robes have r >= b - 1, whereas blue graph paper has b >= r + 3 and bright min_c >= 218
    enclosed_blue_paper = (~visited) & (min_c >= 218) & (b >= r + 3) & (chroma <= 30)
    visited = visited | enclosed_blue_paper

    # Keep only the largest connected foreground component (+ small nearby components like floating halo / weapon tip)
    fg = ~visited
    # Clean stray tiny isolated pixels (e.g. stray dash fragments) via connected components
    comp_id = np.zeros((h, w), dtype=np.int32)
    comps = []
    cid = 0
    for y in range(h):
        for x in range(w):
            if fg[y, x] and comp_id[y, x] == 0:
                cid += 1
                cq = deque([(y, x)])
                comp_id[y, x] = cid
                pixels = []
                min_y = max_y = y
                min_x = max_x = x
                while cq:
                    py, px = cq.popleft()
                    pixels.append((py, px))
                    if py < min_y: min_y = py
                    if py > max_y: max_y = py
                    if px < min_x: min_x = px
                    if px > max_x: max_x = px
                    for ny, nx in ((py - 1, px), (py + 1, px), (py, px - 1), (py, px + 1)):
                        if 0 <= ny < h and 0 <= nx < w and fg[ny, nx] and comp_id[ny, nx] == 0:
                            comp_id[ny, nx] = cid
                            cq.append((ny, nx))
                comps.append((cid, len(pixels), min_y, max_y, min_x, max_x))

    if comps:
        comps.sort(key=lambda c: c[1], reverse=True)
        main_cid, main_size, my0, my1, mx0, mx1 = comps[0]
        keep = {main_cid}
        for c_id, size, y0, y1, x0, x1 in comps[1:]:
            # Keep floating halos above the head (like Acolyte) or disconnected spear/weapon pieces
            # Reject stray tiny horizontal guide-line dashes (height <= 3) or tiny specks (< 16 px)
            ch = y1 - y0 + 1
            cw = x1 - x0 + 1
            if size >= 24 and ch >= 4 and not (ch <= 3 and cw >= 4):
                # Must be reasonably close to main body horizontally & vertically
                if x1 >= mx0 - 14 and x0 <= mx1 + 14 and y1 >= my0 - 24 and y0 <= my1 + 6:
                    keep.add(c_id)
        for c_id, _, _, _, _, _ in comps:
            if c_id not in keep:
                visited[comp_id == c_id] = True

    alpha = np.where(visited, 0, 255).astype(np.uint8)

    # Gentle edge defringe on 1px outer ring
    pad = np.pad(visited, 1, mode="constant", constant_values=True)
    near_bg = pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
    defringe = (~visited) & near_bg & (min_c >= 185) & (b >= r - 5) & (chroma <= 32)
    alpha[defringe] = 110

    out = np.array(rgba, dtype=np.uint8)
    out[:, :, 3] = alpha
    return Image.fromarray(out, "RGBA")


def crop_and_fit(im: Image.Image, target_w: int, target_h: int, bottom_pad: int = 8) -> Image.Image:
    """Trims transparent borders and places sprite nicely bottom-aligned & horizontally centered."""
    bbox = im.getbbox()
    if not bbox:
        return Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    cropped = im.crop(bbox)
    cw, ch = cropped.size
    avail_w = target_w - 12
    avail_h = target_h - bottom_pad - 8
    scale = min(avail_w / cw, avail_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    px = (target_w - nw) // 2
    py = target_h - bottom_pad - nh
    canvas.paste(resized, (px, py), resized)
    return canvas


def split_panel_into_4(panel_im: Image.Image) -> list[Image.Image]:
    """
    Removes graph-paper background across the entire 4-character panel first,
    then finds the 3 cleanest whitespace valleys separating the 4 sprites so
    wide weapons, birds, or carts are NEVER clipped!
    """
    rgba = panel_im.convert("RGBA")
    arr = np.array(rgba, dtype=np.int16)
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    min_c = np.minimum(np.minimum(r, g), b)
    max_c = np.maximum(np.maximum(r, g), b)
    chroma = max_c - min_c

    is_paper = (min_c >= 208) & (b >= r - 6) & (chroma <= 34)
    is_dashed_guide = (min_c >= 165) & (max_c <= 235) & (b >= r - 3) & (chroma <= 26)
    is_bg = is_paper | is_dashed_guide

    # Column foreground density across the middle body height
    fg_col = (~is_bg[8 : h - 6, :]).sum(axis=0)

    # Search for the minimum-density cut column near 25%, 50%, 75% of panel width
    cuts = [0]
    for k in (1, 2, 3):
        approx = int(w * k / 4.0)
        lo = max(cuts[-1] + 45, approx - 36)
        hi = min(w - 45, approx + 36)
        window = fg_col[lo:hi]
        best_offset = int(np.argmin(window))
        # If there's a plateau of zeros, pick the midpoint of the zero run
        min_val = window[best_offset]
        zeros = np.where(window == min_val)[0]
        cut_x = lo + int(zeros[len(zeros) // 2])
        cuts.append(cut_x)
    cuts.append(w)

    cells = []
    for i in range(4):
        cells.append(panel_im.crop((cuts[i], 0, cuts[i + 1], h)))
    return cells


def process_characters():
    os.makedirs(os.path.join(OUT_BASE, "characters"), exist_ok=True)
    sheet = Image.open(CHAR_REF_PATH).convert("RGBA")

    row_spans = [
        (58, 159),   # Row 0: Novice / Swordsman
        (190, 286),  # Row 1: Acolyte / Archer
        (318, 413),  # Row 2: Mage / Merchant
        (446, 547),  # Row 3: Thief / Crusader
    ]
    col_panels = [
        (28, 502),   # Left panel
        (520, 994),  # Right panel
    ]
    job_grid = [
        ["novice", "swordsman"],
        ["acolyte", "archer"],
        ["mage", "merchant"],
        ["thief", "crusader"],
    ]
    dirs = ["front", "threequarter", "side", "back"]

    qa_sprites = []
    for r_idx, (y0, y1) in enumerate(row_spans):
        for c_idx, (x0, x1) in enumerate(col_panels):
            job_id = job_grid[r_idx][c_idx]
            panel = sheet.crop((x0, y0, x1, y1))
            cells = split_panel_into_4(panel)
            row_imgs = []
            for d_idx, dir_name in enumerate(dirs):
                cleaned = remove_graphpaper_bg(cells[d_idx])
                final_im = crop_and_fit(cleaned, 128, 128, bottom_pad=6)
                out_path = os.path.join(OUT_BASE, "characters", f"{job_id}_{dir_name}.png")
                final_im.save(out_path)
                row_imgs.append((f"{job_id}_{dir_name}", final_im))
            qa_sprites.append((job_id, row_imgs))

    # Build QA preview sheet on grass green so we can visually inspect every single character!
    qa = Image.new("RGBA", (8 * 100, 4 * 110), (112, 185, 108, 255))
    for idx, (job_id, row_imgs) in enumerate(qa_sprites):
        row = idx // 2
        col_off = (idx % 2) * 4
        for d_idx, (_, spr) in enumerate(row_imgs):
            thumb = spr.resize((96, 96), Image.Resampling.LANCZOS)
            px = (col_off + d_idx) * 100 + 2
            py = row * 110 + 10
            qa.paste(thumb, (px, py), thumb)
    qa.save(os.path.join(BRAIN_DIR, "qa_characters_preview.png"))
    print("Extracted 32 character sprites with dynamic gap splitting + saved qa_characters_preview.png")


def process_grid_sheet(src_path: str, out_subdir: str, names_grid: list[list[str]], size_map: dict[str, tuple[int, int]]):
    if not src_path or not os.path.exists(src_path):
        print(f"Skipping missing sheet for {out_subdir}")
        return
    os.makedirs(os.path.join(OUT_BASE, out_subdir), exist_ok=True)
    sheet = Image.open(src_path).convert("RGBA")
    w, h = sheet.size
    rows = len(names_grid)
    cols = len(names_grid[0])
    cw = w / cols
    ch = h / rows

    for r in range(rows):
        for c in range(cols):
            name = names_grid[r][c]
            x0 = int(round(c * cw))
            y0 = int(round(r * ch))
            x1 = int(round((c + 1) * cw))
            y1 = int(round((r + 1) * ch))
            cell = sheet.crop((x0, y0, x1, y1))
            cleaned = remove_white_bg_floodfill(cell, thresh=236, soft_band=26)
            tw, th = size_map.get(name, (144, 144))
            final_im = crop_and_fit(cleaned, tw, th, bottom_pad=8)
            out_path = os.path.join(OUT_BASE, out_subdir, f"{name}.png")
            final_im.save(out_path)
            print(f"Saved {out_path} ({tw}x{th})")


def main():
    process_characters()

    npc_path = find_latest("npc_chick_spritesheet_*.jpg")
    process_grid_sheet(
        npc_path,
        "npcs",
        [
            ["npc_kafra", "npc_jobmaster"],
            ["npc_shop", "npc_quest"],
        ],
        {"npc_kafra": (144, 144), "npc_jobmaster": (144, 144), "npc_shop": (144, 144), "npc_quest": (144, 144)},
    )

    mob_path = find_latest("ragnarok_monster_sprites_*.jpg")
    process_grid_sheet(
        mob_path,
        "monsters",
        [
            ["mob_poring", "mob_fabre"],
            ["mob_lunatic", "mob_king_eggy"],
        ],
        {
            "mob_poring": (128, 128),
            "mob_fabre": (128, 128),
            "mob_lunatic": (128, 128),
            "mob_king_eggy": (200, 200),
        },
    )

    prop_path = find_latest("*prop*.jpg") or find_latest("*environment*.jpg") or find_latest("*town*.jpg")
    if prop_path:
        process_grid_sheet(
            prop_path,
            "props",
            [
                ["prop_fountain", "prop_cottage", "prop_oak_tree"],
                ["prop_sakura_tree", "prop_market_stall", "prop_portal_arch"],
            ],
            {
                "prop_fountain": (240, 240),
                "prop_cottage": (280, 280),
                "prop_oak_tree": (220, 240),
                "prop_sakura_tree": (220, 240),
                "prop_market_stall": (220, 200),
                "prop_portal_arch": (220, 240),
            },
        )


if __name__ == "__main__":
    main()
