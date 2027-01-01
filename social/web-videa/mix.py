# Složí hlas, hudbu a zvuky do jedné stopy. Hudba i zvuky jsou vypočítané tady, takže k nim není potřeba žádná licence.
# python3 mix.py <hlas-slozka s 0.wav…> <hlas.json> <sfx.json> <cas-nastupu-beatu> <delka> <vystup.wav>
import sys, json, numpy as np, soundfile as sf
vd, hj, sj, drop, dur, out = sys.argv[1:]; drop = float(drop); dur = float(dur); SR = 44100; N = int(dur * SR)
rng = np.random.default_rng(3); tt = lambda d: np.arange(int(d * SR)) / SR
def put(b, t, x, g=1.):
    i = int(t * SR)
    if i < 0: x = x[-i:]; i = 0
    x = x[:max(0, N - i)]; b[i:i + len(x)] += x * g
def lp(x, fc):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X / (1 + (f / fc) ** 4), len(x))
def bp(x, a, b): return lp(x, b) - lp(x, a)
noise = lambda d: rng.standard_normal(int(d * SR))
def kick(): t = tt(.28); return np.sin(2 * np.pi * (48 * t + 9 * (1 - np.exp(-t * 32)))) * np.exp(-t * 13)
def clap(): t = tt(.2); return bp(noise(.2), 900, 5500) * np.exp(-t * 24) * .8
def hat(d=.05): t = tt(d); x = noise(d); return (x - lp(x, 7500)) * np.exp(-t * 70) * .5
def pluck(f, d=.5): t = tt(d); return sum(np.sin(2 * np.pi * f * k * t) / k ** 1.6 * np.exp(-t * (7 + 5 * k)) for k in (1, 2, 3, 4))
def bass(f, d=.22): t = tt(d); x = sum(np.sin(2 * np.pi * f * k * t) / k for k in range(1, 7)); return lp(x, 520) * np.minimum(1, t * 200) * np.exp(-t * 7)
def pad(fs, d): t = tt(d); return sum(np.sin(2 * np.pi * f * (1 + e) * t + e * 900) for f in fs for e in (-.002, .002)) * np.minimum(1, t * 2) * np.minimum(1, (d - t) * 2) * .12
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
BEAT = 60 / 122; BAR = 4 * BEAT
mus = np.zeros(N); K, C, H = kick(), clap(), hat()
chA = [(45, [57, 60, 64]), (41, [57, 60, 65])]
chB = [(41, [57, 60, 65, 69]), (43, [59, 62, 67, 71]), (45, [60, 64, 69, 72]), (48, [60, 64, 67, 76])]
b0 = -int(np.ceil(drop / BAR))
for b in range(b0, int((dur - drop) / BAR) + 1):
    t0 = drop + b * BAR; on = b >= 0; last = t0 + BAR > dur - 1.2
    r, ch = (chB[b % 4] if on else chA[(b // 2) % 2]); put(mus, t0, pad([hz(x) for x in ch], BAR), .8 if on else .6)
    for q in range(16):
        t = t0 + q * BEAT / 4
        if on:
            if q % 4 == 0 and not last: put(mus, t, K, .85)
            if q in (4, 12) and not last: put(mus, t, C, .42)
            if q % 4 == 2: put(mus, t, H, .5)
            elif q % 2: put(mus, t, H, .18)
            if q % 4 and q % 2 == 0 or q in (3, 11): put(mus, t, bass(hz(r)), .5)
            if q in (0, 3, 6, 8, 11, 14): put(mus, t, pluck(hz(ch[(q * 5 + b) % len(ch)] + 12)), .24)
        else:
            if q % 2 == 0: put(mus, t, H, .3)
            if q in (0, 10): put(mus, t, K, .5)
            if q in (0, 6, 12): put(mus, t, bass(hz(r), .4), .45)
            if q in (4, 7, 14): put(mus, t, pluck(hz(ch[(q + b) % 3])), .16)
t = tt(1.2); put(mus, drop - 1.2, bp(noise(1.2), 500, 6000) * (t / 1.2) ** 3, .3)
def sweep(d, a, b, pk):
    x = noise(d); t = tt(d); w = np.exp(-((t / d - pk) / .2) ** 2); m = t / d; return (bp(x, a, a * 3) * (1 - m) + bp(x, b, b * 2) * m) * w
def sfx(n, v):
    if n == 'whoosh': return sweep(.42, 400, 2500, .45) * .5
    if n == 'swish': return sweep(.5, 250, 5000, .5) * .7
    if n == 'zoom': t = tt(.45); return sweep(.45, 600, 6000, .7) * .6 + np.sin(2 * np.pi * (180 * t + 900 * t ** 2)) * .12 * np.sin(np.pi * t / .45)
    if n == 'thud': t = tt(.35); return np.sin(2 * np.pi * (55 * t + 5 * (1 - np.exp(-t * 40)))) * np.exp(-t * 11) * .9 + lp(noise(.35), 900) * np.exp(-t * 40) * .6
    if n == 'pop': t = tt(.1); return np.sin(2 * np.pi * (420 * t + 3600 * t ** 2)) * np.exp(-t * 38) * .5
    if n == 'tick': t = tt(.03); return np.sin(2 * np.pi * 2100 * t) * np.exp(-t * 190) * .3
    if n == 'click': t = tt(.06); return (noise(.06) * np.exp(-t * 260) + np.sin(2 * np.pi * 1300 * t) * np.exp(-t * 110)) * .5
    if n == 'ding': t = tt(.9); return sum(np.sin(2 * np.pi * f * t) * np.exp(-t * d) * g for f, d, g in ((1318.5, 5, .3), (1975.5, 6, .2), (2637, 9, .1)))
    if n == 'ring': t = tt(.62); return np.sin(2 * np.pi * 440 * t) * np.sign(np.sin(2 * np.pi * 12 * t)).clip(0) * .22 + np.sin(2 * np.pi * 480 * t) * np.sign(np.sin(2 * np.pi * 12 * t)).clip(0) * .22
    if n == 'type':
        x = np.zeros(int(v * SR) + 2000)
        for q in np.arange(0, v, .062): s = tt(.02); i = int(q * SR); x[i:i + len(s)] += noise(.02) * np.exp(-s * 300) * .16
        return x
fx = np.zeros(N)
for e in json.load(open(sj)): put(fx, e['t'], sfx(e['n'], e['v']), 1 if e['n'] == 'type' else e['v'])
vo = np.zeros(N)
for i, l in enumerate(json.load(open(hj))):
    x, sr = sf.read(f'{vd}/{i}.wav'); assert sr == SR; put(vo, l['s'], x)
vo *= .8 / np.abs(vo).max()
w = int(.12 * SR); env = np.convolve(np.abs(vo), np.ones(w) / w, 'same'); duck = 1 - .5 * np.clip(env / .06, 0, 1)
duck = np.convolve(duck, np.ones(w) / w, 'same')
mus *= .34 / np.abs(mus).max() * duck; fx *= .36 / np.abs(fx).max() * (.5 + .5 * duck)
x = vo + mus + fx; f = int(.7 * SR); x[-f:] *= np.linspace(1, 0, f) ** 1.5
rms = lambda a, m: 20 * np.log10(np.sqrt((a[m] ** 2).mean()) + 1e-9); m = env > .03
print('hlas vs. hudba+zvuky v řeči: %.1f dB' % (rms(vo, m) - rms(mus + fx, m)))
sf.write(out, np.tanh(x * 1.05), SR)
