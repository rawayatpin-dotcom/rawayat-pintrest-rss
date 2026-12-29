"""Builds sfx.wav, music.wav and ambience.wav from cues.json. Everything is made here except four bundled Pixabay-licensed hits."""
import json, os, subprocess, sys, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
SR = 48000; P = os.path.dirname(os.path.abspath(__file__)) + '/'; D = json.load(open(P + 'cues.json')); C = D['cues']; L = {l['id']: l for l in D['timing']['lines']}; END = C['end']; N = int(END * SR)
rng = np.random.default_rng(1404)
LIB = P + 'sfx/'
if subprocess.run([sys.executable, P + 'get_sounds.py']).returncode: sys.exit('could not get the five library sounds')
def lib(n):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', LIB + n + '.mp3', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(r, 'f4').astype(float); return x / np.abs(x).max()
def T(d): return np.arange(int(d * SR)) / SR
def filt(x, lo=None, hi=None, o=2):
    if lo: x = sosfilt(butter(o, lo, 'hp', fs=SR, output='sos'), x)
    if hi: x = sosfilt(butter(o, hi, 'lp', fs=SR, output='sos'), x)
    return x
def norm(x): return x / (np.abs(x).max() + 1e-9)
def noise(d): return rng.standard_normal(int(d * SR))
class Bus:
    def __init__(s): s.b = np.zeros((N + SR * 4, 2))
    def add(s, x, t, g=1.0, pan=0.0):
        i = int(round(t * SR)); x = x if i >= 0 else x[-i:]; i = max(i, 0); x = x[:len(s.b) - i]
        s.b[i:i + len(x), 0] += x * g * np.cos((pan + 1) * np.pi / 4) * 1.414; s.b[i:i + len(x), 1] += x * g * np.sin((pan + 1) * np.pi / 4) * 1.414
    def save(s, f, peak=0.8, loopfade=False):
        x = s.b[:N].copy(); e = int(.012 * SR); x[-e:] *= np.linspace(1, 0, e)[:, None]; x *= peak / np.abs(x).max(); wavfile.write(f, SR, (x * 32767).astype('i2'))
# ---------- foley ----------
def hoof(v=1):
    t = T(.13); f = 150 * np.exp(-t * 22) + 62; return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 34) + .5 * filt(noise(.13), 500, 2600) * np.exp(-t * 75)) * v
def thud():
    t = T(.7); f = 120 * np.exp(-t * 14) + 38; return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7) + .45 * filt(noise(.7), 80, 900) * np.exp(-t * 16))
def scratch(d, rate=9):
    t = T(d); e = np.abs(np.sin(np.pi * rate * t + .6 * np.sin(5 * t))) ** 2.2; return norm(filt(noise(d), 1900, 7200) * e * np.minimum(1, (d - t) / .05))
def snap():
    t = T(.22); return norm(filt(noise(.22), 900, 9000) * np.exp(-t * 70) + .8 * filt(noise(.22), 150, 700) * np.exp(-t * 38))
def rustle(d=.34):
    t = T(d); return norm(filt(noise(d), 1500, 6500) * np.sin(np.pi * t / d) ** 1.5 * (.4 + .6 * np.abs(np.sin(2 * np.pi * 17 * t))))
def slide(f0, f1, d, vib=0):
    t = T(d); f = f0 * (f1 / f0) ** (t / d) * (1 + vib * np.sin(2 * np.pi * 7 * t)); p = 2 * np.pi * np.cumsum(f) / SR; return norm((np.sin(p) + .22 * np.sin(2 * p) + .03 * filt(noise(d), 1500, 6000)) * np.minimum(1, t / .03) * np.minimum(1, (d - t) / .07))
def twang(f=130, d=.55):  # low comic string
    t = T(d); m = 1 + .05 * np.sin(2 * np.pi * 11 * t) * np.exp(-t * 4); p = 2 * np.pi * np.cumsum(f * m) / SR; return norm(sum(np.sin(k * p) / k for k in range(1, 9)) * np.exp(-t * 7))
def cricket(d):
    t = T(d); c = np.sin(2 * np.pi * 4350 * t) * (np.sin(2 * np.pi * 33 * t) > 0) ; g = ((t % .62) < .27) * np.clip(np.sin(np.pi * (t % .62) / .27), 0, 1); return filt(c * g, 2500, 7000)
def crow():
    o = np.zeros(int(1.1 * SR))
    for k, a in enumerate((0, .42)):
        t = T(.3); f = (560 - 170 * t / .3) * (1 + .03 * np.sin(2 * np.pi * 60 * t)); s = np.tanh(3 * np.sin(2 * np.pi * np.cumsum(f) / SR) + .7 * filt(noise(.3), 700, 3000)) * np.sin(np.pi * t / .3) ** .5; i = int(a * SR); o[i:i + len(s)] += s
    return norm(filt(o, 500, 3800))
def sneeze_puff():
    t = T(.36); return norm(filt(noise(.36), 700, 6500) * np.exp(-t * 11) * np.minimum(1, t / .008))
S = Bus(); imp, imp2, pop, wh = lib('impact-bass-1'), lib('impact-bass-2'), lib('pop'), lib('whoosh-short')
# hook: something is already happening on frame one
S.add(imp, 0, .75); S.add(slide(1500, 520, C['shh'] - .05, .02), 0, .16); S.add(wh, 0, .5); S.add(wh[::-1], C['shh'] - .42, .3)
S.add(twang(165), C['shh'], .5)
def gallop(a, b, g=.5):
    t = a
    while t < b - .05:
        for k, (o, v) in enumerate(((0, .75), (.105, .6), (.2, 1), (.3, .5))): 
            if t + o < b: S.add(hoof(v), t + o + rng.uniform(-.006, .006), g, (-.3, .3, -.1, .2)[k])
        t += .463
gallop(C['hunt'], C['whip'], .5); S.add(wh, C['hunt'] - .12, .5); S.add(pop, C['hunt'] + .05, .4)
S.add(wh, C['whip'] - .16, .75); S.add(norm(scratch(C['everything'] - C['whip'] - .05, 11)), C['whip'], .26, .2); S.add(pop, C['whip'] + .2, .45)
t = C['whip'] + .05
while t < C['everything'] - .05: S.add(filt(hoof(), 250), t, .3); t += .175      # his running shoes
b = (C['peek'] - C['everything']) / 3
for i in range(3): S.add(scratch(b - .06, 12), C['everything'] + i * b, .3, .35); S.add(hoof(), C['everything'] + i * b, .35)
S.add(sneeze_puff(), C['everything'] + .2, .8, -.3); S.add(slide(210, 150, b * .8, .04), C['everything'] + b, .2, -.3); S.add(scratch(b - .1, 5), C['everything'] + 2 * b, .4, -.4)
S.add(slide(330, 560, (C['slam'] - C['peek']) * .6), C['peek'] + .15, .13, -.2); S.add(snap(), C['slam'], 1.0, .2); S.add(thud(), C['slam'], .3); S.add(twang(110), C['slam'] + .1, .35)
gallop(C['trip'], C['down'], .5); S.add(thud(), C['down'], .6); S.add(twang(98), C['down'], .4)
fly = C['down'] + .12; S.add(slide(480, 1500, (C['hit'] - fly) * .45), fly, .24, -.2); S.add(slide(1500, 330, (C['hit'] - fly) * .53), fly + (C['hit'] - fly) * .46, .26, .1)
S.add(thud(), C['hit'], 1.2); S.add(imp, C['hit'], .8); S.add(rustle(.5), C['hit'] + .08, .3)
S.add(pop, C['fine'] + .1, .5)
for k, pan in (('popR', .7), ('popL', -.7)): S.add(rustle(), C[k] - .05, .55, pan); S.add(pop, C[k] + .03, .35, pan); S.add(scratch(.55, 12), C[k] + .1, .34, pan)
S.add(crow(), L['l11']['end'] + .32, .17, .6)
S.add(rustle(.45), C['sneak'], .22, .6); S.add(scratch(.32, 12), C['sneak'] + .28, .34, .6)
S.add(imp2[int(np.argmax(np.abs(imp2))) - int(.02 * SR):] if np.argmax(np.abs(imp2)) > SR * .02 else imp2, C['twist'], .95); S.add(thud(), C['twist'], .7); S.add(snap(), C['twist'], .4); S.add(scratch(.9, 12), C['twist'] + .75, .22, .2)
S.add(snap(), C['page'], .45); S.add(wh, C['order'] - .2, .4)
for i in range(6): S.add(scratch(.15, 6.6), C['order'] + i * .17, .55, .25)
S.add(pop, C['order'] + .47, .4)
S.add(norm(filt(noise(.3), 90, 800) * np.hanning(int(.3 * SR))), C['deer'] + .15, .4, -.5)
S.add(slide(300, 520, .3), C['deerPan'], .1); S.add(scratch(.62, 12), C['deerPan'] + .12, .5, .3); S.add(twang(123), C['deerPan'] + .75, .45)
S.add(pop, C['today'] + .02, .4); up = lib('riser'); d = END - C['today']; S.add(up[len(up) - int(d * SR):] * np.linspace(0, 1, int(d * SR)) ** 1.4, C['today'], .4)
S.save(P + 'sfx.wav', .85)
# ---------- score: plucked strings and hand drum, five-note scale; it stops dead for the whisper ----------
def pluck(f, d=1.3, bright=.5, dec=.996):
    n = int(SR / f); buf = rng.uniform(-1, 1, n); buf = np.convolve(np.r_[buf, buf], [1 - bright, bright], 'same')[:n]; m = int(d * SR) // n + 1; out = np.empty(n * m)
    for i in range(m): out[i * n:(i + 1) * n] = buf; buf = dec * .5 * (buf + np.roll(buf, 1))
    t = np.arange(len(out)) / SR; x = out - out.mean(); return norm(filt(x, 70)) * np.minimum(1, (len(out) / SR - t) / .05)
def drum(lo=True):
    t = T(.3 if lo else .11); return norm(np.sin(2 * np.pi * np.cumsum((90 * np.exp(-t * 18) + 82) if lo else (240 * np.exp(-t * 30) + 330)) / SR) * np.exp(-t * (13 if lo else 42)) + (.12 if lo else .5) * filt(noise(len(t) / SR), 600, 5000)[:len(t)] * np.exp(-t * 60))
M = Bus(); A = 220.; deg = [0, 3, 5, 7, 10, 12, 15, 17]; f = lambda i, o=0: A * 2 ** ((deg[i] + 12 * o) / 12); bt = 60 / 129.6 / 2  # eighth note = half a gallop
R1 = [0, None, 2, 3, None, 3, 4, 3, 2, None, 1, 2, 0, None, None, 1]; R2 = [5, None, 4, 3, None, 4, 5, 6, 5, None, 4, 3, 2, 3, 4, None]
def groove(a, b, riff, g=1, k0=0):
    t, k = a, k0
    while t < b - .04:
        s = k % 16; n = riff[s]
        if n is not None: M.add(pluck(f(n), min(1.1, b - t + .12)), t, .5 * g, .15)
        if s % 4 == 0: M.add(pluck(f([0, 0, 2, 1][s // 4], -1), min(.9, b - t + .1), .4), t, .5 * g, -.2); M.add(drum(), t, .75 * g)
        if s % 4 == 2 or s in (7, 15): M.add(drum(False), t, .3 * g, .3)
        t += bt; k += 1
for i, n in enumerate((7, 5, 4, 2, 0)): M.add(pluck(f(n), .5), .05 + i * .16, .5)
groove(C['hunt'], C['peek'], R1); 
t = C['peek']; i = 0
while t < C['slam'] - .1: M.add(pluck(f([0, 1, 2, 3, 4, 5][i % 6], -1), .16, .3), t, .5); t += bt; i += 1   # tiptoe
groove(C['trip'], C['down'], R1)
t = C['fine'] + .35; i = 0
while t < C['whisper'] - .25: M.add(pluck(f([0, 2, 1, 3][i % 4], -1), .16, .3), t, .42); t += bt * 2; i += 1
for n in (0, 3, 5): M.add(pluck(f(n), 1.6), C['twist'], .6)
M.add(pluck(f(0, -1), 1.6), C['twist'], .7); M.add(drum(), C['twist'], 1)
groove(C['twist'] + .9, C['page'], R2, .8, 0); groove(C['page'], C['deerPan'], R2); groove(C['deerPan'] + .75, END, R1, 1, 8)
ir = noise(.9) * np.exp(-T(.9) * 7); ir = filt(ir, 300, 5000); ir /= np.sqrt((ir ** 2).sum())
wet = np.stack([fftconvolve(M.b[:, c], np.roll(ir, c * 60))[:len(M.b)] for c in (0, 1)], 1); M.b += .16 * wet
i, j = int((C['whisper'] - .1) * SR), int((C['twist'] - .005) * SR); M.b[i:j] *= np.linspace(1, 0, int(.25 * SR)).tolist() and np.r_[np.linspace(1, 0, int(.25 * SR)), np.zeros(j - i - int(.25 * SR))][:, None]
M.save(P + 'music.wav', .8)
# ---------- place ----------
B = Bus(); w = filt(noise(END + 1), 150, 900) * (.6 + .4 * np.sin(2 * np.pi * .23 * T(END + 1))); hall = filt(noise(END + 1), 60, 300)
def seg(x, a, b, g, fade=.12):
    m = int((b - a) * SR); y = x[int(a * SR):int(a * SR) + m].copy(); q = int(fade * SR); y[:q] *= np.linspace(0, 1, q); y[-q:] *= np.linspace(1, 0, q); B.add(y, a, g)
w, hall = norm(w), norm(hall); seg(w, 0, C['everything'], .5); seg(hall, C['everything'], C['trip'], .4); seg(w, C['trip'], C['whisper'], .5); seg(w, C['whisper'], C['twist'], .16); seg(w, C['twist'], END, .3)
seg(norm(cricket(END)), C['whisper'] + .1, C['twist'], .5)
for a, b in ((C['hunt'], C['whip']), (C['fine'], C['whisper'])):
    t = a + .4
    while t < b - .3: S2 = slide(2900 + rng.uniform(-300, 500), 3900, .09); B.add(S2, t, .16, .5); B.add(S2, t + .13, .12, .5); t += rng.uniform(.9, 1.5)
B.save(P + 'ambience.wav', .6)
