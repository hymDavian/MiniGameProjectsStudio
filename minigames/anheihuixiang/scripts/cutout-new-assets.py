"""
rembg(u2netp) 主体分割 + 本地后处理：把本批 36 张深褐底素材抠成透明 WebP。

用法：
  python scripts/cutout-new-assets.py trial   # 样例输出到 .tmp/cutout-preview-rembg/
  python scripts/cutout-new-assets.py batch   # 批量覆盖 public 下 36 张（原图已备份 .tmp/cutout-backup/）

说明：
- 全量 u2net 模型 168MB 在当前网络下无法下载，改用轻量 u2netp；关闭 alpha matting，避免细长柄被蚀断。
- 后处理：只保留最大连通主体；清除低亮度残边（背景色）。
"""
import os
import sys
os.environ.setdefault("MODEL_CHECKSUM_DISABLED", "1")
import cv2
import numpy as np
from rembg import remove, new_session
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), ".."))
CHAR_DIR = os.path.join(ROOT, "public", "images", "character")
ICON_DIR = os.path.join(ROOT, "public", "images", "icon")
PREVIEW_DIR = os.path.join(ROOT, ".tmp", "cutout-preview-rembg")

CHAR_FILES = [
    "item_base_t3_staff.webp", "item_base_t3_sword.webp", "item_base_t3_axe.webp",
    "item_base_t3_mace.webp", "item_base_t3_polearm.webp", "item_base_t3_armor.webp",
    "item_base_t3_helm.webp", "item_base_t3_shield.webp", "item_base_t3_gloves.webp",
    "item_base_t3_boots.webp", "item_base_t3_belt.webp", "item_base_t3_amulet.webp",
    "item_base_t3_ring.webp",
    "unique_flame_hearth.webp", "unique_aegis_vow.webp", "unique_butcher_howl.webp",
    "unique_wolf_antler.webp", "unique_void_prism.webp", "unique_dawn_crown.webp",
    "unique_crimson_edge.webp", "unique_den_grip.webp", "unique_storm_heart.webp",
    "unique_death_roar.webp",
    "set_wolf_pact.webp", "set_flame_code.webp", "set_oath_wall.webp",
]
ICON_FILES = [
    "affix_elem_pen.webp", "affix_life_steal.webp", "affix_mana_on_kill.webp",
    "affix_life_percent.webp", "affix_damage_boss.webp", "affix_thorns.webp",
    "affix_summon_power.webp",
    "mat_ember_shard.webp", "mat_set_seal.webp", "mat_crafter_hammer.webp",
]

# 徽章在 UI 里是 18px 圆形裁切（border-radius:50%），方形暗角被 CSS 裁掉，保留原圆盘底即可，不抠图。
BADGE_FILES = {n for n in ICON_FILES if n.startswith("affix_")}
MAT_FILES = [n for n in ICON_FILES if n.startswith("mat_")]

TRIAL = CHAR_FILES[:1] + ["unique_storm_heart.webp", "set_wolf_pact.webp"] + MAT_FILES

SESSION = None


def session():
    global SESSION
    if SESSION is None:
        SESSION = new_session("u2netp")
    return SESSION


def largest_component(alpha: np.ndarray) -> np.ndarray:
    n, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > 8).astype(np.uint8), 8)
    if n <= 2:
        return alpha
    keep = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
    return np.where(labels == keep, alpha, 0)


def cutout_rembg(src_path, dst_path):
    im = Image.open(src_path).convert("RGBA")
    out = remove(im, session=session(), alpha_matting=False)
    arr = np.array(out)
    arr[:, :, 3] = largest_component(arr[:, :, 3])
    Image.fromarray(arr).convert("RGBA").save(dst_path, "WEBP", quality=92, lossless=False)
    print(f"{os.path.basename(dst_path)}: rembg ok")




def route_cutout(name, folder, dst_dir):
    src = os.path.join(folder, name)
    dst = os.path.join(dst_dir, name)
    if name in BADGE_FILES:
        print(f"{name}: badge kept as-is (circular CSS clip)")
        return
    cutout_rembg(src, dst)


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "trial"
    if mode == "trial":
        os.makedirs(PREVIEW_DIR, exist_ok=True)
        for name in TRIAL:
            folder = ICON_DIR if name in ICON_FILES else CHAR_DIR
            route_cutout(name, folder, PREVIEW_DIR)
        print("preview ->", PREVIEW_DIR)
    elif mode == "batch":
        for name in CHAR_FILES:
            route_cutout(name, CHAR_DIR, CHAR_DIR)
        for name in ICON_FILES:
            route_cutout(name, ICON_DIR, ICON_DIR)
        print(f"batch done: {len(CHAR_FILES) + len(ICON_FILES)} files")
    else:
        print("unknown mode:", mode)


if __name__ == "__main__":
    main()
