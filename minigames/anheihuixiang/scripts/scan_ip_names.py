import os

terms = [
    '赫拉迪克', '暗黑破坏神', '迪亚波罗', '崔斯特姆', '罗格营地',
    '艾尔', '艾德', '提尔', '奈夫', '爱斯', '伊司', '塔尔', '拉尔',
    '欧特', '书尔', '安姆', '索尔', '夏尔', '多尔', '海尔', '埃欧',
    '卢姆', '法尔', '蓝姆', '普尔', '乌姆', '马尔', '古尔', '维克斯',
    '欧姆', '苏尔', '查姆', '佐德',
    '叶子', '钢铁', '隐秘', '精神', '洞察', '韵律', '力量', '知识',
    '烟雾', '黑色',
    '火球术', '冰霜新星', '连锁闪电', '圣光弹', '神圣之盾',
    '狂乱', '旋风斩', '战吼', '嗜血', '召唤狼群', '熔岩爆裂',
    '荆棘缠绕', '橡木智者', '力量光环', '反抗光环', '庇护光环',
    '混沌之眼', '守誓者', '血吼', '林地之心', '灰烬之握', '夜行',
    '贪婪之环', '骸骨守望', '翠影枝',
]
patterns = ['rune.key', 'def.key', 'old.name', ' ${', '暗黑2', '暗黑式']
exts = {'.js', '.json', '.md', '.html', '.css', '.txt', '.py'}
for root in ['src', 'docs', 'public', 'scripts']:
    if not os.path.isdir(root):
        continue
    for dirpath, _, files in os.walk(root):
        for name in files:
            if os.path.splitext(name)[1].lower() not in exts:
                continue
            path = os.path.join(dirpath, name)
            if path.endswith('scan_ip_names.py'):
                continue
            try:
                text = open(path, encoding='utf-8').read()
            except Exception:
                continue
            for index, line in enumerate(text.splitlines(), 1):
                hits = [term for term in terms if term in line]
                hits += [pattern for pattern in patterns if pattern in line]
                if hits:
                    print(f"{path}:{index}: [{','.join(hits)}] {line.strip()[:240]}")
