from pathlib import Path
from PIL import Image, ImageDraw

assets = Path(r"G:\workspace\LumiShelf\assets")
assets.mkdir(parents=True, exist_ok=True)
size = 512
img = Image.new("RGBA", (size, size), (13, 16, 22, 255))
d = ImageDraw.Draw(img)
# rounded amber square
margin = 64
d.rounded_rectangle((margin, margin, size - margin, size - margin), radius=94, fill=(239, 178, 103, 255))
# aperture ring
cx = cy = size // 2
ring = 130
d.ellipse((cx - ring, cy - ring, cx + ring, cy + ring), outline=(42, 29, 14, 255), width=34)
d.ellipse((cx - 54, cy - 54, cx + 54, cy + 54), fill=(42, 29, 14, 255))
d.ellipse((cx + 40, cy - 92, cx + 86, cy - 46), fill=(255, 243, 220, 190))
# outer subtle border
d.rounded_rectangle((margin, margin, size - margin, size - margin), radius=94, outline=(255, 222, 172, 100), width=4)
img.save(assets / "icon.png")
img.save(assets / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print("created", assets / "icon.ico", (assets / "icon.ico").stat().st_size)
