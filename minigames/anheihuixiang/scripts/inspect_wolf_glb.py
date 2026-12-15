"""只读提取幽狼 GLB 的节点和位移轨道，核对动作位移负责人。"""
import json
import struct
from pathlib import Path

source = Path('public/models/灰狼3D模型-b170b16e.glb')
raw = source.read_bytes()
assert raw[:4] == b'glTF'
offset = 12
model = None
binary = None
while offset < len(raw):
    size, kind = struct.unpack_from('<II', raw, offset)
    chunk = raw[offset + 8:offset + 8 + size]
    if kind == 0x4E4F534A:
        model = json.loads(chunk)
    elif kind == 0x004E4942:
        binary = chunk
    offset += 8 + size

def values(index):
    accessor = model['accessors'][index]
    view = model['bufferViews'][accessor['bufferView']]
    assert accessor['componentType'] == 5126
    width = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[accessor['type']]
    start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
    stride = view.get('byteStride', width * 4)
    return [struct.unpack_from('<' + 'f' * width, binary, start + i * stride) for i in range(accessor['count'])]

report = {'nodes': [], 'translations': []}
for i, node in enumerate(model['nodes']):
    report['nodes'].append({'index': i, 'name': node.get('name', ''), 'children': node.get('children', []), 'translation': node.get('translation', [0, 0, 0])})
for animation in model.get('animations', []):
    for channel in animation['channels']:
        if channel['target']['path'] != 'translation':
            continue
        index = channel['target']['node']
        sampler = animation['samplers'][channel['sampler']]
        data = values(sampler['output'])
        report['translations'].append({'clip': animation['name'], 'node': index, 'name': model['nodes'][index].get('name', ''), 'min': [min(v[k] for v in data) for k in range(3)], 'max': [max(v[k] for v in data) for k in range(3)]})
Path('docs/diagnostics/wolf-glb-structure.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(report, ensure_ascii=False))
