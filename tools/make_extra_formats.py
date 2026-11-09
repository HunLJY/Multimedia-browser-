import sys
from pathlib import Path

sys.path.insert(0, r"G:\workspace\LumiShelf\vendor")
from PIL import Image
from pillow_heif import register_heif_opener

register_heif_opener()
root = Path(r"G:\workspace\LumiShelf\samples\创作")
coast = Image.open(r"G:\workspace\LumiShelf\samples\旅行\海岸余晖.jpg").convert("RGB")
coast.thumbnail((1800, 1800), Image.Resampling.LANCZOS)
coast.save(root / "海岸晨光.heic", quality=82)
dunes = Image.open(r"G:\workspace\LumiShelf\samples\旅行\沙丘光影.jpg").convert("RGB")
dunes.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
dunes.save(root / "印刷样张.tif", compression="tiff_lzw")
for file in [root / "海岸晨光.heic", root / "印刷样张.tif"]:
    print(file.name, file.stat().st_size)
