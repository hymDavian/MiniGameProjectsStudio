# 软著材料工具包（通用）

给任意子游戏办**中国版权保护中心 R11 软件著作权登记**用的一套脚本 + 手写签章素材。
从《猩红之约》的实际申请流程里沉淀出来的，踩过的坑写在最后一节，别再重走。

```
shared/copyright/
├── scripts/
│   ├── _kitcfg.py              公共配置：--project / --src / 文件名覆盖
│   ├── gen-copyright-pdfs.py   生成源程序 PDF（前30+后30页）与用户手册 PDF
│   ├── gen-copyright-scans.py  手机照片 → A4 PDF（自动 EXIF 方向、裁白边）
│   ├── extract-signature.py    从签章页照片抠出手写笔迹 → 透明底 PNG
│   ├── merge-signed-form.py    照片手写笔迹 → 搬到原 PDF 干净页面（清晰版）
│   ├── merge-submission-pdf.py 申请表 4 页 + 身份证 → 一个 5 页 PDF
│   └── resign-form.py          换了新流水号：把旧笔迹层贴到新申请表，免重签
├── assets/                     透明底手写素材（承诺语 / 签名 / 身份证号）
└── README.md
```

## 路径约定

脚本不再写死项目路径，三种方式指定目标项目，优先级从高到低：

```powershell
python scripts/resign-form.py --project ..\..\minigames\anheihuixiang
$env:CP_PROJECT = "..\..\minigames\anheihuixiang"; python scripts/resign-form.py
# 都不给：用当前工作目录
```

- 输出统一写到 `<项目>/copyright/`
- 原始照片默认取 `~/Downloads`，可用 `--src` 或 `CP_SRC` 指定
- 具体文件名用环境变量覆盖，键：`CP_FORM` `CP_CLEAR` `CP_OLD` `CP_NEW` `CP_ID` `CP_ID_PHOTO` `CP_OUT`

依赖：`python -m pip install pymupdf reportlab pillow numpy opencv-python`

## 标准流程

1. **鉴别材料**：`gen-copyright-pdfs.py` 生成源程序（60 页）与用户手册（12 页）PDF。
   源程序取「前 30 + 后 30」页、每页 50 行；页眉写「软件名 版本」+ 页码。
2. **平台填报**：全部字段填完 → 上传两份鉴别材料 → 下一步 → 选收件地址 → 确认填报。
3. **打印签章页**：平台「打印签章页」按钮 → 浏览器打印 → 目标选「Microsoft Print to PDF」。
   这一份是**申请确认签章页/申请表**（4 页），必须打印成纸、手写签名后再扫回来。
4. **手写**：在「以上划线部分内容请在下方手抄写」下方**手抄**那句话，再签姓名、写 18 位身份证号、写日期。
   电子签名贴图会被退件。
5. **扫回**：手机拍照 → `gen-copyright-scans.py` 转 A4 PDF。
6. **提纯（可选）**：`merge-signed-form.py` 把笔迹搬到原 PDF，得到「清晰版」，比拍照件干净。
7. **抠素材（可选）**：`extract-signature.py` 抠出透明底笔迹，留作以后复用。
8. **合并上传**：`merge-submission-pdf.py` 把申请表 4 页 + 身份证页合成**一个 PDF**，
   平台「上传签章页」只收一个文件，分开放会被打回。
9. 点「确认提交」→ 状态变「待受理」。

## 换了流水号怎么办（最省事的一条）

新申请的表格式样没变，所以不需要重新打印手写：

```powershell
$env:CP_OLD   = "申请表.pdf"                        # 旧空白申请表（笔迹基准）
$env:CP_CLEAR = "签章页_申请表_旧_清晰版.pdf"        # 旧清晰版 = 旧PDF + 笔迹
$env:CP_NEW   = "申请表_2026R11Lxxxxxxx.pdf"        # 新下载的申请表
$env:CP_OUT   = "附表及身份证_新流水号.pdf"
python scripts/resign-form.py --project <项目>
```

原理：`笔迹层 = 清晰版 − 旧PDF`（灰度差），再按整页坐标贴到新申请表第 3 页。
只要两版是同一套模板，就完全对齐；脚本已把墨迹限制在「手抄/签名/身份证号」区域内，不会带出表格线残差。
第 4 页纯清单，不需要笔迹。

## 手写素材怎么用

`assets/` 里是透明底 PNG（300dpi 观感），直接拖进 Word / PPT / WPS 即可：

| 文件 | 像素 | 建议插入宽度 |
|---|---|---|
| 手抄承诺_胡原铭.png | 2170×166 | 184 mm（近满宽，等比缩放） |
| 签名_胡原铭.png | 150×76 | 13 mm |
| 签名_胡原铭_纯黑.png | 150×76 | 13 mm（打印更实，推荐） |
| 身份证号_胡原铭.png | 382×87 | 32 mm |
| 签名与身份证号_胡原铭.png | 382×159 | 32 mm |

注意：**平台不接受贴图替代手写**，这套素材只用于副本、内部文档、演示材料。

## 踩过的坑（别重试）

1. 自动找纸张四边（亮度阈值 / 暗色 bbox / 行列梯度）全部不可靠，会把纸张边缘当表格底边，竖向被拉伸 14%。
   改用「长直线投影」实测表格外框的四个角，透视校正才准。
2. `cv2.findTransformECC` 在这类照片上不收敛；Canny/二值模板匹配相关度只有 0.1 左右，别指望它对齐。
3. 笔迹提取必须在 **200dpi**；300dpi 下印刷笔画相对更粗，减法后残渣暴增。
4. 自动聚类给素材命名会把二维码块、表格线残渣当笔迹，导致命名错位 → 用「固定搜索区域 + 区域内墨迹紧包围盒」。
5. 用户打印的第 4 页可能比系统 PDF 多出手写区，两者版式不同（比例 0.72 vs 1.09），逐像素对齐不可能，
   这种情况用「净化扫描件」（去背景 + 对比拉伸 + 居中排 A4）。
6. 上传环节只要一个 PDF：申请表 + 身份证必须合到一起，文件名直接用「软件名_申请表及身份证_流水号.pdf」。