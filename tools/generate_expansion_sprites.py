"""
Tamago Kingdom Online — Expansion Sprite Generator
Generates 14 distinct escalating monsters/MVPs + 2 new NPCs matching the exact
thick dark-brown outline (#482B1E), glossy cel-shaded cute chibi Tamago style.
Outputs crisp RGBA transparent PNGs + a visual QA sheet on grass/slate.
"""

import os
import math
import colorsys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT_BASE = r"C:\MMORPG\client\public\assets"
BRAIN_DIR = r"C:\Users\ryuch\.gemini\antigravity\brain\92e20db1-f51d-42bd-a93f-947ea8eefdbc"
OUTLINE = (72, 43, 30, 255)


def recolor_sprite(
    src_path: str,
    hue_shift: float = 0.0,
    sat_mult: float = 1.0,
    val_mult: float = 1.0,
    preserve_dark_below: float = 0.28,
    tint_rgb: tuple[int, int, int] | None = None,
    tint_strength: float = 0.0,
) -> Image.Image:
    """Perceptually shifts hue/sat/val while keeping dark-brown outlines and bright specular whites crisp."""
    im = Image.open(src_path).convert("RGBA")
    arr = np.array(im, dtype=np.float32)
    h, w, _ = arr.shape
    out = arr.copy()

    for y in range(h):
        for x in range(w):
            a = arr[y, x, 3]
            if a < 10:
                continue
            r, g, b = arr[y, x, 0] / 255.0, arr[y, x, 1] / 255.0, arr[y, x, 2] / 255.0
            hh, ss, vv = colorsys.rgb_to_hsv(r, g, b)
            # Keep dark outlines & pure bright white highlights intact
            if vv < preserve_dark_below:
                continue
            if ss < 0.08 and vv > 0.88:
                continue
            nh = (hh + hue_shift) % 1.0
            ns = min(1.0, ss * sat_mult)
            nv = min(1.0, vv * val_mult)
            nr, ng, nb = colorsys.hsv_to_rgb(nh, ns, nv)
            if tint_rgb is not None and tint_strength > 0:
                nr = nr * (1 - tint_strength) + (tint_rgb[0] / 255.0) * tint_strength
                ng = ng * (1 - tint_strength) + (tint_rgb[1] / 255.0) * tint_strength
                nb = nb * (1 - tint_strength) + (tint_rgb[2] / 255.0) * tint_strength
            out[y, x, 0] = min(255, nr * 255)
            out[y, x, 1] = min(255, ng * 255)
            out[y, x, 2] = min(255, nb * 255)
    return Image.fromarray(out.astype(np.uint8), "RGBA")


def new_hq(size: int = 512) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im, "RGBA")


def recolor_hue_range(
    src_path: str,
    hue_min: float,
    hue_max: float,
    target_hue: float,
    sat_mult: float = 1.0,
    val_mult: float = 1.0,
    wrap: bool = False,
) -> Image.Image:
    """Selectively recolors ONLY pixels in a specific hue band (e.g. cape or bandana) while keeping chick feathers untouched!"""
    im = Image.open(src_path).convert("RGBA")
    arr = np.array(im, dtype=np.float32)
    h, w, _ = arr.shape
    out = arr.copy()
    for y in range(h):
        for x in range(w):
            if arr[y, x, 3] < 10:
                continue
            r, g, b = arr[y, x, 0] / 255.0, arr[y, x, 1] / 255.0, arr[y, x, 2] / 255.0
            hh, ss, vv = colorsys.rgb_to_hsv(r, g, b)
            if ss < 0.22 or vv < 0.22:
                continue
            in_band = (hh >= hue_min or hh <= hue_max) if wrap else (hue_min <= hh <= hue_max)
            if not in_band:
                continue
            nr, ng, nb = colorsys.hsv_to_rgb(target_hue, min(1.0, ss * sat_mult), min(1.0, vv * val_mult))
            out[y, x, 0] = min(255, nr * 255)
            out[y, x, 1] = min(255, ng * 255)
            out[y, x, 2] = min(255, nb * 255)
    return Image.fromarray(out.astype(np.uint8), "RGBA")


def downscale_fit(im: Image.Image, target: int = 128, bottom_pad: int = 6) -> Image.Image:
    bbox = im.getbbox()
    if not bbox:
        return Image.new("RGBA", (target, target), (0, 0, 0, 0))
    crop = im.crop(bbox)
    cw, ch = crop.size
    avail = target - 10
    sc = min(avail / cw, (target - bottom_pad - 6) / ch)
    nw, nh = max(1, int(round(cw * sc))), max(1, int(round(ch * sc)))
    res = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target, target), (0, 0, 0, 0))
    canvas.paste(res, ((target - nw) // 2, target - bottom_pad - nh), res)
    return canvas


def draw_cute_face(
    d: ImageDraw.ImageDraw,
    cx: int,
    cy: int,
    eye_dx: int = 44,
    eye_r: int = 16,
    eye_color=(56, 32, 24, 255),
    blush_color=(255, 145, 165, 175),
    angry: bool = False,
    glowing_eyes: tuple[int, int, int, int] | None = None,
    mouth: str = "smile",
):
    # Cheeks
    for side in (-1, 1):
        bx = cx + side * (eye_dx + 22)
        d.ellipse([bx - 20, cy + 8, bx + 20, cy + 32], fill=blush_color)

    # Eyes
    for side in (-1, 1):
        ex = cx + side * eye_dx
        d.ellipse([ex - eye_r, cy - eye_r, ex + eye_r, cy + eye_r], fill=eye_color)
        if glowing_eyes:
            ir = max(5, int(eye_r * 0.58))
            d.ellipse([ex - ir, cy - ir, ex + ir, cy + ir], fill=glowing_eyes)
        # Specular shine
        d.ellipse([ex - eye_r + 5, cy - eye_r + 4, ex - eye_r + 14, cy - eye_r + 13], fill=(255, 255, 255, 240))
        d.ellipse([ex + 2, cy + 4, ex + 8, cy + 10], fill=(255, 255, 255, 200))
        if angry:
            if side == -1:
                d.line([ex - 18, cy - eye_r - 6, ex + 16, cy - eye_r + 6], fill=OUTLINE, width=9)
            else:
                d.line([ex - 16, cy - eye_r + 6, ex + 18, cy - eye_r - 6], fill=OUTLINE, width=9)

    # Mouth / Beak
    if mouth == "smile":
        d.arc([cx - 18, cy + 4, cx + 18, cy + 28], start=15, end=165, fill=OUTLINE, width=8)
    elif mouth == "frown":
        d.arc([cx - 16, cy + 16, cx + 16, cy + 34], start=195, end=345, fill=OUTLINE, width=8)
    elif mouth == "beak":
        d.polygon([(cx, cy + 2), (cx - 18, cy + 18), (cx, cy + 30), (cx + 18, cy + 18)], fill=(255, 168, 52, 255), outline=OUTLINE)
        d.line([(cx - 16, cy + 18), (cx + 16, cy + 18)], fill=OUTLINE, width=5)
    elif mouth == "fangs":
        d.arc([cx - 20, cy + 6, cx + 20, cy + 28], start=10, end=170, fill=OUTLINE, width=7)
        d.polygon([(cx - 12, cy + 16), (cx - 7, cy + 30), (cx - 2, cy + 18)], fill=(255, 255, 255, 255), outline=OUTLINE)
        d.polygon([(cx + 12, cy + 16), (cx + 7, cy + 30), (cx + 2, cy + 18)], fill=(255, 255, 255, 255), outline=OUTLINE)


def make_drops():
    # Golden sunlit tangerine Drops from Poring
    im = recolor_sprite(os.path.join(OUT_BASE, "monsters", "mob_poring.png"), hue_shift=0.11, sat_mult=1.35, val_mult=1.04)
    im.save(os.path.join(OUT_BASE, "monsters", "mob_drops.png"))


def make_poporing():
    # Vivid mint-emerald Poporing with cute purple bubbles
    base = recolor_sprite(os.path.join(OUT_BASE, "monsters", "mob_poring.png"), hue_shift=0.38, sat_mult=1.25, val_mult=0.95)
    hq = base.resize((512, 512), Image.Resampling.LANCZOS)
    d = ImageDraw.Draw(hq)
    for bx, by, br in ((112, 130, 26), (402, 152, 22), (382, 92, 14)):
        d.ellipse([bx - br, by - br, bx + br, by + br], fill=(178, 108, 255, 220), outline=OUTLINE, width=8)
        d.ellipse([bx - br + 7, by - br + 6, bx - br + 16, by - br + 15], fill=(255, 255, 255, 230))
    downscale_fit(hq, 128).save(os.path.join(OUT_BASE, "monsters", "mob_poporing.png"))


def make_arch_marin():
    # Grand sapphire-blue Arch-Slime Marin [Mini-Boss] with glowing ice-crystal crown!
    base = recolor_sprite(os.path.join(OUT_BASE, "monsters", "mob_poring.png"), hue_shift=0.58, sat_mult=1.45, val_mult=0.98)
    hq = Image.new("RGBA", (560, 560), (0, 0, 0, 0))
    scaled = base.resize((440, 440), Image.Resampling.LANCZOS)
    hq.paste(scaled, (60, 105), scaled)
    d = ImageDraw.Draw(hq)
    # Faceted cyan ice crown perched atop
    crown_pts = [
        (165, 190), (195, 78), (242, 152), (280, 42), (318, 152), (365, 78), (395, 190)
    ]
    d.polygon(crown_pts, fill=(125, 226, 255, 245), outline=OUTLINE)
    d.line(crown_pts + [crown_pts[0]], fill=OUTLINE, width=10, joint="curve")
    # Center sapphire gem
    d.polygon([(280, 108), (258, 146), (280, 174), (302, 146)], fill=(56, 152, 255, 255), outline=OUTLINE)
    # Floating frost crystals
    for fx, fy, fr in ((86, 230, 20), (474, 245, 22), (450, 130, 14)):
        d.polygon([(fx, fy - fr), (fx + fr, fy), (fx, fy + fr), (fx - fr, fy)], fill=(186, 244, 255, 240), outline=OUTLINE)
    downscale_fit(hq, 184).save(os.path.join(OUT_BASE, "monsters", "mob_arch_marin.png"))


def make_spore_chick():
    # Cute red-and-cream cavern mushroom chickling!
    im, d = new_hq(512)
    # Feet
    for fx in (206, 306):
        d.ellipse([fx - 26, 412, fx + 26, 448], fill=(240, 204, 156, 255), outline=OUTLINE, width=10)
    # Plump cream mushroom stem body
    d.ellipse([142, 224, 370, 434], fill=(255, 242, 214, 255), outline=OUTLINE, width=12)
    # Soft bottom shadow on stem
    d.arc([152, 245, 360, 424], start=15, end=165, fill=(228, 204, 164, 255), width=18)
    # Big glossy crimson-coral mushroom cap!
    d.chord([62, 68, 450, 344], start=180, end=360, fill=(235, 86, 108, 255), outline=OUTLINE, width=12)
    d.ellipse([66, 186, 446, 266], fill=(212, 68, 92, 255), outline=OUTLINE, width=12)
    d.chord([62, 68, 450, 344], start=180, end=360, fill=(235, 86, 108, 255), outline=OUTLINE, width=12)
    # Cute cream & glowing cyan mushroom spots
    for sx, sy, sr, col in (
        (158, 148, 28, (255, 248, 232, 255)),
        (256, 114, 32, (255, 248, 232, 255)),
        (354, 150, 26, (255, 248, 232, 255)),
        (206, 184, 16, (132, 242, 255, 245)),
        (312, 184, 16, (132, 242, 255, 245)),
    ):
        d.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=col, outline=OUTLINE, width=7)
    draw_cute_face(d, 256, 322, eye_dx=46, eye_r=17, mouth="smile")
    downscale_fit(im, 128).save(os.path.join(OUT_BASE, "monsters", "mob_spore_chick.png"))


def make_crystal_golem():
    # Chubby indigo stone golem sprouting glowing cyan crystals!
    im, d = new_hq(512)
    # Back crystal spikes
    spikes = [
        [(165, 195), (120, 62), (218, 155)],
        [(256, 160), (256, 32), (308, 150)],
        [(345, 195), (398, 68), (298, 158)],
    ]
    for pts in spikes:
        d.polygon(pts, fill=(84, 214, 255, 255), outline=OUTLINE)
        d.line(pts + [pts[0]], fill=OUTLINE, width=10, joint="curve")
    # Sturdy stone feet
    for fx in (188, 324):
        d.rounded_rectangle([fx - 38, 392, fx + 38, 456], radius=22, fill=(104, 112, 152, 255), outline=OUTLINE, width=12)
    # Chunky stone arms
    d.rounded_rectangle([54, 232, 138, 366], radius=34, fill=(116, 126, 168, 255), outline=OUTLINE, width=12)
    d.rounded_rectangle([374, 232, 458, 366], radius=34, fill=(116, 126, 168, 255), outline=OUTLINE, width=12)
    # Main round boulder torso
    d.ellipse([106, 138, 406, 424], fill=(132, 144, 188, 255), outline=OUTLINE, width=13)
    # Lighter rock highlight & chest crystal gem
    d.ellipse([136, 162, 250, 224], fill=(166, 178, 220, 175))
    d.polygon([(256, 316), (226, 356), (256, 396), (286, 356)], fill=(108, 236, 255, 255), outline=OUTLINE)
    d.line([(256, 316), (226, 356), (256, 396), (286, 356), (256, 316)], fill=OUTLINE, width=8)
    draw_cute_face(
        d,
        256,
        256,
        eye_dx=54,
        eye_r=20,
        eye_color=(36, 36, 68, 255),
        glowing_eyes=(102, 242, 255, 255),
        blush_color=(120, 200, 255, 110),
        angry=True,
        mouth="frown",
    )
    downscale_fit(im, 140).save(os.path.join(OUT_BASE, "monsters", "mob_crystal_golem.png"))


def make_shadow_bat():
    # Fluffy cute purple chibi batling with scalloped wings!
    im, d = new_hq(512)
    # Left & right scalloped bat wings
    lw = [(180, 260), (42, 168), (64, 294), (118, 276), (110, 344), (186, 326)]
    rw = [(332, 260), (470, 168), (448, 294), (394, 276), (402, 344), (326, 326)]
    for wpts in (lw, rw):
        d.polygon(wpts, fill=(96, 72, 148, 255), outline=OUTLINE)
        d.line(wpts + [wpts[0]], fill=OUTLINE, width=10, joint="curve")
    # Pointy ears
    for side in (-1, 1):
        ep = [(256 + side * 42, 168), (256 + side * 98, 76), (256 + side * 102, 206)]
        d.polygon(ep, fill=(122, 92, 182, 255), outline=OUTLINE)
        d.line(ep + [ep[0]], fill=OUTLINE, width=10, joint="curve")
        ip = [(256 + side * 56, 166), (256 + side * 88, 108), (256 + side * 88, 186)]
        d.polygon(ip, fill=(214, 134, 198, 255))
    # Fluffy round bat body
    d.ellipse([146, 150, 366, 378], fill=(128, 96, 192, 255), outline=OUTLINE, width=12)
    # Soft chest tuff
    d.ellipse([198, 290, 314, 364], fill=(176, 148, 224, 220))
    draw_cute_face(
        d,
        256,
        258,
        eye_dx=46,
        eye_r=19,
        eye_color=(42, 24, 58, 255),
        glowing_eyes=(255, 222, 74, 255),
        blush_color=(244, 128, 186, 155),
        angry=True,
        mouth="fangs",
    )
    downscale_fit(im, 128).save(os.path.join(OUT_BASE, "monsters", "mob_shadow_bat.png"))


def make_sand_peco():
    # Speedy golden desert Peco-Chick with cute red scarf & crest!
    im, d = new_hq(512)
    # Tail feathers
    d.polygon([(346, 294), (444, 232), (414, 326), (450, 356), (344, 358)], fill=(238, 142, 54, 255), outline=OUTLINE)
    d.line([(346, 294), (444, 232), (414, 326), (450, 356), (344, 358)], fill=OUTLINE, width=10, joint="curve")
    # Orange bird legs
    for lx in (212, 292):
        d.line([(lx, 386), (lx, 444)], fill=(230, 126, 34, 255), width=14)
        d.line([(lx - 22, 446), (lx + 22, 446)], fill=OUTLINE, width=10)
    # Plump golden desert chick body
    d.ellipse([126, 166, 378, 412], fill=(255, 206, 86, 255), outline=OUTLINE, width=12)
    # Top desert feather plume
    plume = [(236, 174), (206, 74), (256, 134), (288, 66), (296, 170)]
    d.polygon(plume, fill=(244, 108, 64, 255), outline=OUTLINE)
    d.line(plume + [plume[0]], fill=OUTLINE, width=10, joint="curve")
    # Cute crimson desert scarf
    d.rounded_rectangle([144, 314, 358, 358], radius=18, fill=(224, 72, 72, 255), outline=OUTLINE, width=10)
    d.polygon([(310, 342), (376, 396), (334, 414), (288, 354)], fill=(204, 56, 56, 255), outline=OUTLINE)
    draw_cute_face(d, 246, 254, eye_dx=46, eye_r=17, angry=True, mouth="beak")
    downscale_fit(im, 132).save(os.path.join(OUT_BASE, "monsters", "mob_sand_peco.png"))


def make_cactus_muka():
    # Iconic RO cute emerald Cactus Muka with pink desert flower!
    im, d = new_hq(512)
    # Cactus arms
    d.rounded_rectangle([72, 212, 160, 326], radius=38, fill=(76, 186, 98, 255), outline=OUTLINE, width=12)
    d.rounded_rectangle([352, 198, 440, 312], radius=38, fill=(76, 186, 98, 255), outline=OUTLINE, width=12)
    # Plump vertical cactus torso
    d.rounded_rectangle([138, 128, 374, 444], radius=108, fill=(88, 204, 108, 255), outline=OUTLINE, width=13)
    # Vertical rib highlights
    d.line([(204, 166), (204, 414)], fill=(62, 164, 82, 190), width=8)
    d.line([(308, 166), (308, 414)], fill=(62, 164, 82, 190), width=8)
    # Cute little desert spines
    for sx, sy, dx, dy in ((136, 202, -16, -6), (376, 192, 16, -6), (138, 348, -16, 4), (374, 344, 16, 4)):
        d.line([(sx, sy), (sx + dx, sy + dy)], fill=OUTLINE, width=7)
    # Blooming pink cactus flower on head!
    fx, fy = 256, 118
    for a in range(0, 360, 60):
        px = fx + int(math.cos(math.radians(a)) * 30)
        py = fy + int(math.sin(math.radians(a)) * 22)
        d.ellipse([px - 22, py - 20, px + 22, py + 20], fill=(255, 134, 178, 255), outline=OUTLINE, width=8)
    d.ellipse([fx - 18, fy - 18, fx + 18, fy + 18], fill=(255, 224, 92, 255), outline=OUTLINE, width=7)
    draw_cute_face(d, 256, 266, eye_dx=46, eye_r=17, angry=True, mouth="frown")
    downscale_fit(im, 136).save(os.path.join(OUT_BASE, "monsters", "mob_cactus_muka.png"))


def make_desert_scorpion():
    # Fiery ruby-amber cute chibi desert scorpion with seamlessly connected curved tail!
    im, d = new_hq(512)
    # Connected curved segmented stinger tail arching over top
    tail_nodes = [(346, 286, 36), (378, 240, 33), (386, 186, 31), (362, 134, 28), (314, 102, 25)]
    for tx, ty, tr in tail_nodes:
        d.ellipse([tx - tr, ty - tr, tx + tr, ty + tr], fill=(238, 102, 48, 255), outline=OUTLINE, width=10)
    # Sharp golden stinger tip connected neatly to top tail segment
    d.polygon([(304, 82), (242, 86), (296, 122)], fill=(255, 214, 74, 255), outline=OUTLINE)
    d.line([(304, 82), (242, 86), (296, 122), (304, 82)], fill=OUTLINE, width=9)
    # Snapping front pincers
    for side in (-1, 1):
        px = 256 + side * 138
        d.ellipse([px - 44, 278, px + 44, 362], fill=(246, 118, 52, 255), outline=OUTLINE, width=11)
    # Little legs
    for lx in (166, 206, 306, 346):
        d.line([(lx, 372), (lx, 434)], fill=OUTLINE, width=12)
    # Glossy oval scorpion shell body
    d.ellipse([126, 204, 386, 408], fill=(244, 112, 54, 255), outline=OUTLINE, width=13)
    d.ellipse([162, 224, 350, 302], fill=(255, 190, 128, 120))
    draw_cute_face(
        d,
        256,
        304,
        eye_dx=46,
        eye_r=17,
        glowing_eyes=(255, 238, 112, 255),
        angry=True,
        mouth="fangs",
    )
    downscale_fit(im, 136).save(os.path.join(OUT_BASE, "monsters", "mob_desert_scorpion.png"))


def make_egg_sphinx():
    # Pharaoh Egg-Sphinx [MVP]: Golden King Eggy transformed with blue-gold Nemes headdress & desert wings!
    base = recolor_sprite(os.path.join(OUT_BASE, "monsters", "mob_king_eggy.png"), hue_shift=-0.02, sat_mult=1.18, val_mult=1.02)
    hq = Image.new("RGBA", (600, 600), (0, 0, 0, 0))
    d = ImageDraw.Draw(hq)
    # Golden solar wings behind body
    lw = [(220, 310), (34, 188), (64, 294), (92, 370), (225, 375)]
    rw = [(380, 310), (566, 188), (536, 294), (508, 370), (375, 375)]
    for wpts in (lw, rw):
        d.polygon(wpts, fill=(255, 212, 82, 255), outline=OUTLINE)
        d.line(wpts + [wpts[0]], fill=OUTLINE, width=11, joint="curve")
    # Blue-and-gold striped Pharaoh Nemes headdress flaps
    nemes = [(160, 178), (440, 178), (476, 356), (402, 378), (198, 378), (124, 356)]
    d.polygon(nemes, fill=(38, 102, 198, 255), outline=OUTLINE)
    for sy in (210, 254, 298, 342):
        d.line([(148, sy), (452, sy)], fill=(255, 212, 74, 255), width=14)
    d.line(nemes + [nemes[0]], fill=OUTLINE, width=11, joint="curve")
    # Paste golden egg body cleanly in front
    body = base.resize((440, 440), Image.Resampling.LANCZOS)
    hq.paste(body, (80, 118), body)
    # Solar ruby cobra jewel crest on forehead
    d.ellipse([268, 134, 332, 198], fill=(255, 210, 62, 255), outline=OUTLINE, width=9)
    d.polygon([(300, 146), (282, 166), (300, 186), (318, 166)], fill=(235, 52, 78, 255), outline=OUTLINE)
    downscale_fit(hq, 200).save(os.path.join(OUT_BASE, "monsters", "mob_egg_sphinx.png"))


def make_cursed_knight():
    # Dark twilight Glast Eggheim Cursed Egg Knight from swordsman_front!
    base = recolor_sprite(
        os.path.join(OUT_BASE, "characters", "swordsman_front.png"),
        hue_shift=0.72,
        sat_mult=1.25,
        val_mult=0.76,
        tint_rgb=(120, 74, 185),
        tint_strength=0.35,
    )
    hq = base.resize((512, 512), Image.Resampling.LANCZOS)
    d = ImageDraw.Draw(hq)
    # Glowing crimson-violet cursed eyes inside helm
    for ex in (224, 286):
        d.ellipse([ex - 12, 232, ex + 12, 252], fill=(255, 68, 168, 255))
    downscale_fit(hq, 144).save(os.path.join(OUT_BASE, "monsters", "mob_cursed_knight.png"))


def make_wraith_chick():
    # Floating ghostly twilight phantom chick!
    im, d = new_hq(512)
    # Wispy translucent spectral body & cloak
    ghost = [
        (132, 210), (146, 110), (256, 72), (366, 110), (380, 210),
        (398, 412), (344, 376), (298, 434), (256, 386), (212, 436), (166, 378), (114, 412)
    ]
    d.polygon(ghost, fill=(134, 112, 218, 235), outline=OUTLINE)
    d.line(ghost + [ghost[0]], fill=OUTLINE, width=11, joint="curve")
    # Dark hood face interior
    d.ellipse([166, 152, 346, 314], fill=(42, 28, 72, 248), outline=OUTLINE, width=10)
    # Floating spirit wisps
    for wx, wy, wr in ((86, 200, 18), (428, 188, 20), (418, 312, 13)):
        d.ellipse([wx - wr, wy - wr, wx + wr, wy + wr], fill=(124, 238, 255, 220), outline=OUTLINE, width=6)
    draw_cute_face(
        d,
        256,
        234,
        eye_dx=42,
        eye_r=19,
        eye_color=(32, 18, 56, 255),
        glowing_eyes=(102, 246, 255, 255),
        blush_color=(168, 112, 255, 130),
        angry=True,
        mouth="frown",
    )
    downscale_fit(im, 136).save(os.path.join(OUT_BASE, "monsters", "mob_wraith_chick.png"))


def make_abyss_chimera():
    # Fierce-cute crimson & obsidian winged beast chick!
    im, d = new_hq(512)
    # Spiked dark wings
    lw = [(158, 230), (30, 114), (56, 272), (108, 336), (166, 316)]
    rw = [(354, 230), (482, 114), (456, 272), (404, 336), (346, 316)]
    for wpts in (lw, rw):
        d.polygon(wpts, fill=(92, 38, 78, 255), outline=OUTLINE)
        d.line(wpts + [wpts[0]], fill=OUTLINE, width=10, joint="curve")
    # Fluffy fiery crimson mane
    for a in range(0, 360, 30):
        mx = 256 + int(math.cos(math.radians(a)) * 132)
        my = 264 + int(math.sin(math.radians(a)) * 124)
        d.ellipse([mx - 42, my - 42, mx + 42, my + 42], fill=(198, 52, 86, 255), outline=OUTLINE, width=9)
    # Obsidian-plum round body
    d.ellipse([134, 148, 378, 392], fill=(82, 48, 108, 255), outline=OUTLINE, width=12)
    # Sharp golden horns
    d.polygon([(186, 158), (138, 62), (222, 136)], fill=(255, 206, 82, 255), outline=OUTLINE)
    d.polygon([(326, 158), (374, 62), (290, 136)], fill=(255, 206, 82, 255), outline=OUTLINE)
    draw_cute_face(
        d,
        256,
        266,
        eye_dx=48,
        eye_r=20,
        eye_color=(36, 16, 42, 255),
        glowing_eyes=(255, 194, 52, 255),
        blush_color=(255, 92, 132, 140),
        angry=True,
        mouth="fangs",
    )
    downscale_fit(im, 152).save(os.path.join(OUT_BASE, "monsters", "mob_abyss_chimera.png"))


def make_emperor_bapho():
    # ENDGAME MVP: Emperor Bapho-Chick with attached curved Ram Horns, Twilight Armor & Glowing Violet Scythe!
    base = recolor_sprite(
        os.path.join(OUT_BASE, "monsters", "mob_king_eggy.png"),
        hue_shift=0.68,
        sat_mult=1.15,
        val_mult=0.84,
        tint_rgb=(112, 56, 168),
        tint_strength=0.38,
    )
    hq = Image.new("RGBA", (640, 640), (0, 0, 0, 0))
    d = ImageDraw.Draw(hq, "RGBA")

    # Massive curved Baphomet Ram Horns anchored firmly to sides of the egg head!
    left_horn = [(275, 235), (200, 148), (112, 178), (108, 272), (166, 266), (156, 212), (204, 204), (255, 268)]
    right_horn = [(365, 235), (440, 148), (528, 178), (532, 272), (474, 266), (484, 212), (436, 204), (385, 268)]
    for hpts in (left_horn, right_horn):
        d.polygon(hpts, fill=(242, 198, 96, 255), outline=OUTLINE)
        d.line(hpts + [hpts[0]], fill=OUTLINE, width=11, joint="curve")

    # Towering Crescent Moon Scythe positioned cleanly on the far right
    d.line([(548, 548), (566, 108)], fill=(128, 78, 48, 255), width=18)
    d.line([(548, 548), (566, 108)], fill=OUTLINE, width=6)
    blade = [(566, 102), (446, 52), (398, 128), (476, 114), (558, 164)]
    d.polygon(blade, fill=(214, 138, 255, 255), outline=OUTLINE)
    d.line(blade + [blade[0]], fill=OUTLINE, width=10, joint="curve")

    # Paste twilight King Eggy boss body cleanly centered in front of horn roots
    body = base.resize((450, 450), Image.Resampling.LANCZOS)
    hq.paste(body, (95, 136), body)

    # Glowing violet emperor eyes
    for ex in (284, 356):
        d.ellipse([ex - 16, 318, ex + 16, 344], fill=(238, 118, 255, 255), outline=OUTLINE, width=4)
        d.ellipse([ex - 6, 323, ex + 6, 335], fill=(255, 255, 255, 255))

    downscale_fit(hq, 220).save(os.path.join(OUT_BASE, "monsters", "mob_emperor_bapho.png"))


def make_expansion_npcs():
    # 1. Vulcan Chick <Blacksmith & Refiner>: Merchant chick with selective crimson forge bandana!
    bs = recolor_hue_range(
        os.path.join(OUT_BASE, "characters", "merchant_front.png"),
        hue_min=0.19,
        hue_max=0.45,
        target_hue=0.01,
        sat_mult=1.35,
        val_mult=0.95,
    )
    bs.resize((144, 144), Image.Resampling.LANCZOS).save(os.path.join(OUT_BASE, "npcs", "npc_blacksmith.png"))

    # 2. Field Outpost Scout: Quest Captain chick with selective emerald expedition cape (keeping sunny yellow chick intact!)
    sc = recolor_hue_range(
        os.path.join(OUT_BASE, "npcs", "npc_quest.png"),
        hue_min=0.92,
        hue_max=0.05,
        target_hue=0.39,
        sat_mult=1.05,
        val_mult=0.92,
        wrap=True,
    )
    sc.save(os.path.join(OUT_BASE, "npcs", "npc_scout.png"))


def build_qa_sheet():
    names = [
        ("monsters", "mob_drops"), ("monsters", "mob_poporing"), ("monsters", "mob_arch_marin"), ("monsters", "mob_spore_chick"),
        ("monsters", "mob_crystal_golem"), ("monsters", "mob_shadow_bat"), ("monsters", "mob_sand_peco"), ("monsters", "mob_cactus_muka"),
        ("monsters", "mob_desert_scorpion"), ("monsters", "mob_egg_sphinx"), ("monsters", "mob_cursed_knight"), ("monsters", "mob_wraith_chick"),
        ("monsters", "mob_abyss_chimera"), ("monsters", "mob_emperor_bapho"), ("npcs", "npc_blacksmith"), ("npcs", "npc_scout"),
    ]
    qa = Image.new("RGBA", (4 * 140, 4 * 140), (74, 128, 92, 255))
    for i, (sub, name) in enumerate(names):
        p = os.path.join(OUT_BASE, sub, f"{name}.png")
        if os.path.exists(p):
            spr = Image.open(p).convert("RGBA").resize((124, 124), Image.Resampling.LANCZOS)
            qa.paste(spr, ((i % 4) * 140 + 8, (i // 4) * 140 + 8), spr)
    qa.save(os.path.join(BRAIN_DIR, "qa_expansion_sprites.png"))
    print("Generated all 14 expansion monsters + 2 NPCs + qa_expansion_sprites.png!")


def main():
    make_drops()
    make_poporing()
    make_arch_marin()
    make_spore_chick()
    make_crystal_golem()
    make_shadow_bat()
    make_sand_peco()
    make_cactus_muka()
    make_desert_scorpion()
    make_egg_sphinx()
    make_cursed_knight()
    make_wraith_chick()
    make_abyss_chimera()
    make_emperor_bapho()
    make_expansion_npcs()
    build_qa_sheet()


if __name__ == "__main__":
    main()
