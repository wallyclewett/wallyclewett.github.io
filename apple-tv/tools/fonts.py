"""Unpacks the page's fonts into the kind Apple TV reads. From the repository's root: python3 apple-tv/tools/fonts.py    It needs fonttools and brotli."""
from pathlib import Path
from shutil import copy
from fontTools.ttLib import TTFont

here, there = Path('wallyweather/fonts'), Path('apple-tv/shared/Fonts')
for name in ('Barlow-500', 'Barlow-600', 'BarlowSemiCondensed-500', 'BarlowSemiCondensed-600'):
    font = TTFont(here / f'{name}.woff2')
    font.flavor = None
    font.save(there / f'{name}.ttf')
copy(here / 'OFL.txt', there)  # their licence goes wherever they go
