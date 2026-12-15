# -*- coding: utf-8 -*-
"""TapTap H5 上传 zip：根目录下仅一层 game/，条目名用正斜杠。

用法: python pack-taptap-zip.py <gameDir> <zipPath>
"""
import os
import posixpath
import sys
import zipfile


def main() -> None:
    root, out = sys.argv[1], sys.argv[2]
    if os.path.exists(out):
        os.remove(out)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for dirpath, _, files in os.walk(root):
            for name in files:
                full = os.path.join(dirpath, name)
                rel = os.path.relpath(full, root).replace(os.sep, "/")
                z.write(full, posixpath.join("game", rel))
    print("packed", out)


if __name__ == "__main__":
    main()