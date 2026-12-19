"""Music, narration, captions and files for one or more films, after render.mjs.
<python with numpy and scipy> video/sound.py <masters folder> <film>…  ->  <masters>/<film>.mp4 (1080p), docs/media/films/<film>.mp4 (720p), .jpg, .vtt"""
import hashlib, json, re, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
from synth import SR, bass, bell, lp, marimba, pad, piano, reverb, rng, sub, timp
H = Path(__file__).resolve().parent; PUB = H.parent / 'docs/media/films'; PUB.mkdir(exist_ok=True); LINES = json.loads((H / 'narration/lines.json').read_text())
POSTER = {'guide': ('g1', -.6), 'data': ('d1', -.8), 'home': ('h1', -1.2), 'grant': ('f1', -1.2), 'door': ('n1', -1.2)}; STORY = ('home', 'grant', 'door')
#        beats a minute, four chords (bass note, notes), character
STYLE = {'guide': (92, [(50, [62, 66, 69, 74]), (47, [62, 66, 71, 74]), (43, [62, 67, 71, 74]), (45, [61, 64, 69, 73])], 'light'), 'data': (84, [(48, [60, 64, 67, 72]), (45, [60, 64, 69, 72]), (41, [60, 65, 69, 72]), (43, [59, 62, 67, 71])], 'light'),
         'home': (72, [(48, [60, 64, 67, 72]), (45, [60, 64, 69, 72]), (41, [60, 65, 69, 72]), (43, [59, 62, 67, 71])], 'film'), 'grant': (66, [(50, [62, 65, 69, 74]), (46, [62, 65, 70, 74]), (41, [60, 65, 69, 72]), (48, [60, 64, 67, 72])], 'film'),
         'door': (70, [(45, [60, 64, 69, 72]), (41, [60, 65, 69, 72]), (48, [60, 64, 67, 72]), (43, [59, 62, 67, 71])], 'film')}
def music(film, f):
    bpm, ch, kind = STYLE[film]; end = f['end']; N = int(end * SR); L, R = np.zeros(N + SR * 6), np.zeros(N + SR * 6); beat = 60 / bpm; bar = 4 * beat
    def add(x, t, g, pan=0.):
        i = int(t * SR)
        if 0 <= i < len(L): x = x[:len(L) - i]; L[i:i + len(x)] += x * g * np.cos((pan + 1) * np.pi / 4); R[i:i + len(x)] += x * g * np.sin((pan + 1) * np.pi / 4)
    last = f['scenes'][-1]['start'] - .2; t, b = .4, 0
    while t < last - bar * .3:
        root, ns = ch[b % 4]; g = min(1, t / last)
        for i, n in enumerate(ns[:3]): add(pad(n - (12 if kind in ('film', 'curious') else 0), bar + 1.6, 900 + 1100 * g), t, (.10 if kind == 'light' else .14) * (.6 + .6 * g), (i - 1) * .5)
        if kind != 'light' or b % 2 == 0: add(bass(root - 12 if root > 44 else root, bar, 1.1), t, .30 * (.5 + .7 * g))
        if kind == 'light':
            for s in ([0, 3, 6] if b % 2 else [0, 3, 4, 6]): add(marimba(ns[(s + b) % 4] + (12 if s == 6 else 0)), t + s * beat / 2 + rng.normal(0, .004), .17, rng.uniform(-.5, .5))
        elif kind == 'curious':
            for s in range(0, 8, 2 if g < .4 else 1): add(piano(ns[(s * 3 + b) % 4], 1.6, .6), t + s * beat / 2, .11 * (1 if s % 4 == 0 else .7), rng.uniform(-.4, .4))
            if b % 4 == 3: add(bell(ns[3] + 12, 3), t + 2 * beat, .07, .4)
        elif kind == 'story':
            for s in ([0, 3, 6] if g < .25 else [0, 2, 3, 5, 6] if g < .6 else range(8)): add(marimba(ns[(s * 3 + b) % 4] + (12 if s % 4 == 3 and g > .5 else 0)), t + s * beat / 2 + rng.normal(0, .004), .16 + .10 * g, rng.uniform(-.5, .5))
            if b % 2 == 0: add(piano(ns[3], 3, .7), t, .22)
            if g > .55: add(timp(root - 12, 1.6), t, .22)
        else:
            for s, n in [(0, ns[0]), (2, ns[2]), (3, ns[3]), (5, ns[1] + 12), (6, ns[3])] if g > .3 else [(0, ns[0]), (3, ns[2]), (6, ns[3])]: add(piano(n, 4, .7), t + s * beat / 2 + rng.normal(0, .008), .24 + .08 * g, rng.uniform(-.3, .3))
            add(sub(root - 12, bar + 2), t, .12 * g)
            if g > .5 and b % 2 == 0: add(timp(root - 12, 2.4), t, .25)
        t += bar; b += 1
    root, ns = ch[0]
    for i, n in enumerate([ns[0], ns[1], ns[2], ns[3], ns[1] + 12, ns[2] + 12]): add((piano if kind in ('film', 'curious') else marimba)(n, 3.4), last + .3 + i * .12, .3, (-1) ** i * .4)
    for i, n in enumerate(ns[:3]): add(pad(n - 12, end - last, 1600), last, .22, (i - 1) * .5)
    add(bell(ns[3] + 12, 4), last + 1.1, .10)
    if kind in ('story', 'film'): # a soft air sound into every cut
        for s in f['scenes'][1:]:
            n = int(1.4 * SR); x = lp(rng.normal(0, 1, n), 1500) * np.sin(np.linspace(0, np.pi, n)) ** 3; add(x, s['start'] - .9, .10, rng.uniform(-.4, .4))
    L, R = reverb(L, R, 2.4, .24); return L[:N], R[:N]
def voice(f, N):
    V = np.zeros(N); segs = []
    for s in f['scenes']:
        w = H / f'narration/chosen/{s["id"]}.wav'
        if not w.exists():
            if s['id'] in LINES: raise SystemExit(f'no narration for {s["id"]}')
            continue
        sr, x = wavfile.read(w); x = x.astype(float) / (32768 if x.dtype == np.int16 else 1); x = x if x.ndim == 1 else x.mean(1); dur = len(x) / sr; x = x if sr == SR else resample_poly(x, SR, sr)
        x = x / np.sqrt(np.mean(x[np.abs(x) > .02] ** 2)) * .12; e = int(.012 * SR); x[:e] *= np.linspace(0, 1, e); x[-3 * e:] *= np.linspace(1, 0, 3 * e); t = s['start'] + .8; i = int(t * SR); n = min(len(x), N - i); V[i:i + n] += x[:n]; segs.append((t, dur, LINES[s['id']]['cap']))
    return np.tanh(V * 1.1) / 1.1, segs
def captions(segs, most=62):
    z = lambda s: '%02d:%02d:%06.3f' % (s // 3600, s // 60 % 60, s % 60); out = []
    for t, d, text in segs:
        ps = []
        for q in re.findall(r'(?:[^.?!]|\.(?=\d))+[.?!]*\s*', text):
            cur = ''
            for p in re.findall(r'[^,:]+[,:]?\s*', q.strip()):
                if cur and len((cur + p).strip()) > most: ps.append(cur.strip()); cur = ''
                cur += p
            if cur.strip(): ps.append(cur.strip())
        m = []  # very short sentences share one caption
        for p in ps:
            if m and len(m[-1]) + len(p) < 46 and (len(p) < 16 or len(m[-1]) < 16): m[-1] += ' ' + p
            else: m.append(p)
        w = [len(p) + 6 for p in m]
        for p, k in zip(m, w): e = t + d * k / sum(w); out.append(f'{len(out) + 1}\n{z(t)} --> {z(e)}\n{p}\n'); t = e
    return 'WEBVTT\n\n' + '\n'.join(out)
run = lambda *a: subprocess.run(['ffmpeg', '-hide_banner', '-y', *map(str, a)], check=True, capture_output=True, text=True).stderr
out = Path(sys.argv[1]); out.mkdir(exist_ok=True)
for film in sys.argv[2:]:
    f = json.loads((H / f'out/{film}.json').read_text()); N = int(f['end'] * SR); V, segs = voice(f, N); L, R = music(film, f); a = np.arange(N) / SR; end = f['end']
    duck = np.ones(N); low = .34 if film in STORY else .30
    for t, d, _ in segs: duck[max(0, int((t - .2) * SR)):min(N, int((t + d + .15) * SR))] = low
    k = int(.4 * SR); duck = np.convolve(duck, np.ones(k) / k, mode='same'); m = max(np.abs(L).max(), np.abs(R).max()); g = (.42 if film in STORY else .30) / m * duck * np.minimum(1, a / .6) * np.clip((end - a) / 1.5, 0, 1)
    o = np.stack([L * g + V, R * g + V], 1); w = H / f'out/{film}.wav'; wavfile.write(w, SR, (o / max(1, np.abs(o).max() / .95) * 32767).astype(np.int16))
    j = json.loads(re.search(r'\{[^{}]+\}', run('-i', w, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-')).group())
    ln = f"loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true"
    v = H / f'out/{film}.mp4'; tag = ['-metadata', 'title=ייעוץ וחקיקה, מאגר פתוח', '-metadata', 'comment=הקריינות הופקה בבינה מלאכותית בקולו של ד״ר אריאל נבו', '-movflags', '+faststart']
    run('-i', v, '-i', w, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', ln, '-ar', 48000, '-c:a', 'aac', '-b:a', '192k', *tag, out / f'{film}.mp4')
    run('-i', v, '-i', w, '-map', '0:v', '-map', '1:a', '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', 25 if film in STORY else 24, '-maxrate', '1800k', '-bufsize', '3600k', '-g', 100, '-pix_fmt', 'yuv420p', '-af', ln, '-ar', 48000, '-c:a', 'aac', '-b:a', '112k', *tag, PUB / f'{film}.mp4')
    pid, off = POSTER[film]; s = next(x for x in f['scenes'] if x['id'] == pid); run('-ss', round(s['start'] + s['d'] + off, 2), '-i', v, '-frames:v', 1, '-vf', 'scale=1280:720:flags=lanczos', '-q:v', 4, PUB / f'{film}.jpg')
    info = H.parent / 'docs/data/films.json'; J = json.loads(info.read_text()) if info.exists() else {}; m4 = (PUB / f'{film}.mp4').read_bytes(); J[film] = {'s': round(end, 1), 'mb': round(len(m4) / 1e6, 1), 'v': hashlib.sha256(m4).hexdigest()[:8], 'text': [LINES[x['id']]['cap'] for x in f['scenes'] if x['id'] in LINES]}; info.write_text(json.dumps(J, ensure_ascii=False) + '\n')
    cap = captions(segs); (PUB / f'{film}.vtt').write_text(cap, 'utf8'); (out / f'{film}.vtt').write_text(cap, 'utf8'); print(film, f'{end:.1f} s', f'{(PUB / f"{film}.mp4").stat().st_size / 1e6:.1f} MB', f"loudness before {j['input_i']}", flush=True)
