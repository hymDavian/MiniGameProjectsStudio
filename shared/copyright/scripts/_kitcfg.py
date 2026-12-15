# -*- coding: utf-8 -*-
"""软著工具包公共配置：把脚本里写死的项目路径/文件名换成可传入的参数。

约定
  --project <dir>   目标项目根目录（默认：当前工作目录，或环境变量 CP_PROJECT）
  --src <dir>       原始素材目录，一般是手机照片所在目录（默认 ~/Downloads，或 CP_SRC）
  输出统一写到 <project>/copyright/

命名覆盖（都用环境变量，避免改脚本）
  CP_FORM      已签章申请表 PDF        CP_CLEAR   签字后的「清晰版」PDF
  CP_OLD       上一版空白申请表 PDF    CP_NEW     新流水号申请表 PDF
  CP_ID        身份证页 PDF            CP_ID_PHOTO 身份证照片
  CP_OUT       合并输出 PDF

用法示例
  python scripts/resign-form.py --project ../minigames/anheihuixiang
  $env:CP_NEW = "申请表_2026R11L4527018.pdf"; python scripts/resign-form.py
"""
import argparse
import os

_parser = None

DEFAULTS = {
    "form": "签章页_申请表_清晰版.pdf",
    "clear": "签章页_申请表_清晰版.pdf",
    "old": "申请表.pdf",
    "new": "申请表_新流水号.pdf",
    "id": "身份证复印件.pdf",
    "id_photo": "IMG_3501.PNG",
    "out": "申请表及身份证_合并.pdf",
}


def _parse():
    global _parser
    if _parser is None:
        p = argparse.ArgumentParser(add_help=False)
        p.add_argument("--project", default=None)
        p.add_argument("--src", default=None)
        known, _ = p.parse_known_args()
        _parser = known
    return _parser


def project_root():
    """项目根：--project > CP_PROJECT > 当前工作目录。"""
    a = _parse()
    root = a.project or os.environ.get("CP_PROJECT") or os.getcwd()
    return os.path.abspath(root)


def copyright_dir(root=None):
    root = root or project_root()
    d = os.path.join(root, "copyright")
    os.makedirs(d, exist_ok=True)
    return d


def src_dir():
    """原始照片目录：--src > CP_SRC > 用户下载目录。"""
    a = _parse()
    d = a.src or os.environ.get("CP_SRC") or os.path.join(os.path.expanduser("~"), "Downloads")
    return os.path.abspath(d)


def pick(key):
    """取文件名，可被 CP_<KEY> 覆盖。"""
    return os.environ.get("CP_" + key.upper()) or DEFAULTS[key]


def out(key_or_name, cp=None):
    """拼出 copyright/ 下的路径；key 支持 form/clear/old/new/id/out。"""
    cp = cp or copyright_dir()
    name = DEFAULTS.get(key_or_name) and (os.environ.get("CP_" + key_or_name.upper()) or DEFAULTS[key_or_name])
    return os.path.join(cp, name or key_or_name)