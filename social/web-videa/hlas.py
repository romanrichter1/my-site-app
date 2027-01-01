# Český hlas zdarma: Supertonic 3 (MIT) přes sherpa-onnx, hlas 6 = hlubší mužský, 0 až 4 jsou ženské.
# pip install sherpa-onnx soundfile; model: github.com/k2-fsa/sherpa-onnx, release tts-models, sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2
# python3 hlas.py <slozka modelu> <vety.txt: pauza|věta na řádek> <slozka pro wav> <hlas.json> [hlas]
import json, os, sys, numpy as np, sherpa_onnx as s, soundfile as sf
m, src, out, js = sys.argv[1:5]; sid = int(sys.argv[5]) if len(sys.argv) > 5 else 6
f = lambda n: os.path.join(m, n); os.makedirs(out, exist_ok=True)
tts = s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(num_threads=4, supertonic=s.OfflineTtsSupertonicModelConfig(
    f('duration_predictor.int8.onnx'), f('text_encoder.int8.onnx'), f('vector_estimator.int8.onnx'), f('vocoder.int8.onnx'), f('tts.json'), f('unicode_indexer.bin'), f('voice.bin')))))
T, t = [], 0
for i, line in enumerate(l for l in open(src, encoding='utf-8') if l.strip()):
    gap, text = line.strip().split('|'); g = s.GenerationConfig(); g.sid = sid; g.speed = 1.22; g.num_steps = 16; g.extra = {'lang': 'cs'}
    a = tts.generate(text, g); sr = a.sample_rate; x = np.array(a.samples, dtype=np.float32)
    e = np.where(np.abs(x) > .012)[0]; x = x[max(0, e[0] - int(.02 * sr)):e[-1] + int(.06 * sr)]
    sf.write(f'{out}/{i}.wav', x, sr); t += float(gap); w = int(.01 * sr); p = []; c = 0
    for j, q in enumerate([np.abs(x[k:k + w]).max() < .015 for k in range(0, len(x), w)] + [False]):
        if q: c += 1
        else:
            if c >= 9: p.append([round((j - c) * .01, 2), round(j * .01, 2)])
            c = 0
    T.append(dict(s=round(t, 3), d=round(len(x) / sr, 3), p=p)); t += len(x) / sr
json.dump(T, open(js, 'w')); open(js.replace('.json', '.js'), 'w').write('window.T = ' + json.dumps(T))  # hlas.json + hlas.js
