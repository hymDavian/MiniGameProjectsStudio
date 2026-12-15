"""只读检查现有WAV的实际时长、有效声段、RMS及重复内容，不生成新音频。"""
import array
import hashlib
import json
import math
import pathlib
import sys
import wave

rows = []
for path in sorted(pathlib.Path('public/audio').rglob('*.wav')):
    with wave.open(str(path), 'rb') as wav:
        rate, channels, width, frames = wav.getframerate(), wav.getnchannels(), wav.getsampwidth(), wav.getnframes()
        raw = wav.readframes(frames)
    if width != 2:
        raise ValueError('Only PCM16 expected: ' + str(path))
    samples = array.array('h', raw)
    if sys.byteorder != 'little':
        samples.byteswap()
    block = max(1, int(rate * .05)) * channels
    levels = []
    for start in range(0, len(samples), block):
        values = samples[start:start + block]
        levels.append(math.sqrt(sum(value * value for value in values) / max(1, len(values))) / 32768)
    audible = [i for i, rms in enumerate(levels) if rms > .00031623]
    duration = frames / rate
    rows.append({'path': str(path), 'duration': duration, 'sampleRate': rate, 'channels': channels,
                 'peak': max(map(abs, samples), default=0) / 32768,
                 'rms': math.sqrt(sum(value * value for value in samples) / max(1, len(samples))) / 32768,
                 'leadingQuietSeconds': audible[0] * .05 if audible else duration,
                 'trailingQuietSeconds': max(0, duration - (audible[-1] + 1) * .05) if audible else duration,
                 'sha256': hashlib.sha256(raw).hexdigest()})
report = {'wavCount': len(rows), 'uniquePcm': len({row['sha256'] for row in rows}), 'files': rows}
pathlib.Path('docs/diagnostics/audio-files.json').write_text(json.dumps(report, ensure_ascii=False, indent=2))
print(json.dumps(report, ensure_ascii=False))
