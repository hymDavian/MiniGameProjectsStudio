# -*- coding: utf-8 -*-
"""虎扑 Shaper 上传 zip：根目录直接是 Web 根（index.html 在第一层）。

用法: python pack-hupu-zip.py <packageDir> <zipPath>
"""
import os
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
                z.write(full, rel)
    print("packed", out)


if __name__ == "__main__":
    main()