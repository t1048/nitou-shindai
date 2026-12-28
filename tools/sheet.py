"""撮った画像を 6 枚ずつ並べる: uv run --with pillow python tools/sheet.py"""
import glob
from PIL import Image
f = sorted(glob.glob('docs/screenshots/[0-9]*.png'))
for i in range(0, len(f), 6):
    s = Image.new('RGB', (1600, 1350))
    for j, p in enumerate(f[i:i + 6]):
        s.paste(Image.open(p).convert('RGB').resize((800, 450)), (j % 2 * 800, j // 2 * 450))
    s.save(f'docs/screenshots/sheet{i // 6}.jpg', quality=88)
