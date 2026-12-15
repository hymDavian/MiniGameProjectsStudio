"""将已生成音乐做确定性循环母带：保留来源，去尾静音、柔化高频、统一电平并交叉接缝。"""
import array
import json
import math
import pathlib
import sys
import wave

SOURCES = [
    ('public/audio/bgm/AI音乐-Original instrumenta-1.wav', 'public/audio/bgm/menu-loop.wav', .10, 2400),
    ('public/audio/bgm/AI音乐-Original instrumenta-1 (1).wav', 'public/audio/bgm/dungeon-loop.wav', .07, 1400),
]
reports = []
for source, output, target, cutoff in SOURCES:
    with wave.open(source, 'rb') as wav:
        channels, rate, width = wav.getnchannels(), wav.getframerate(), wav.getsampwidth()
        if width != 2:
            raise ValueError('Expected PCM16')
        values = array.array('h', wav.readframes(wav.getnframes()))
    if sys.byteorder != 'little':
        values.byteswap()
    block = max(1, int(rate * .05)) * channels
    active_end = len(values)
    for end in range(len(values), block, -block):
        chunk = values[end - block:end]
        if math.sqrt(sum(value * value for value in chunk) / len(chunk)) / 32768 > .00031623:
            active_end = end
            break
    active_end -= active_end % channels
    # 温和低通减轻合成器尖锐高频；不新增旋律、节拍或声景内容。
    alpha = 1 - math.exp(-2 * math.pi * cutoff / rate)
    previous = [0.0] * channels
    filtered = array.array('f')
    for index in range(active_end):
        channel = index % channels
        previous[channel] += alpha * (values[index] / 32768 - previous[channel])
        filtered.append(previous[channel])
    overlap = int(rate * 1.2) * channels
    if len(filtered) <= overlap * 3:
        raise ValueError('Not enough material for a loop')
    result = array.array('f', filtered[overlap:-overlap])
    for index in range(overlap):
        weight = (index // channels) / (overlap // channels - 1)
        result.append(filtered[-overlap + index] * (1 - weight) + filtered[index] * weight)
    rms = math.sqrt(sum(value * value for value in result) / len(result))
    gain = min(target / max(.000001, rms), .88 / max(.000001, max(map(abs, result))))
    pcm = array.array('h', (max(-32767, min(32767, round(value * gain * 32767))) for value in result))
    if sys.byteorder != 'little':
        pcm.byteswap()
    with wave.open(output, 'wb') as wav:
        wav.setnchannels(channels)
        wav.setsampwidth(2)
        wav.setframerate(rate)
        wav.writeframes(pcm.tobytes())
    seam = max(abs(result[-channels + ch] - result[ch]) * gain for ch in range(channels))
    reports.append({'source': source, 'output': output, 'seconds': len(result) / channels / rate,
                    'rms': rms * gain, 'crossfadeSeconds': 1.2, 'seamSampleDelta': seam, 'cutoffHz': cutoff})
pathlib.Path('docs/diagnostics/audio-loops.json').write_text(json.dumps(reports, ensure_ascii=False, indent=2))
print(json.dumps(reports, ensure_ascii=False))
