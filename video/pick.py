"""Choose the best take of every line by the transcripts of screen_takes.py, and write narration/timing.json.
python3 video/pick.py <screen.txt>… ; a line that has no good take is printed, to clone again."""
import json, re, shutil, subprocess, sys, wave
from pathlib import Path
H = Path(__file__).resolve().parent / 'narration'; (H / 'chosen').mkdir(exist_ok=True); L = json.loads((H / 'lines.json').read_text()); T = {}
for f in sys.argv[1:]:
    for l in open(f, encoding='utf8'):
        p = l.rstrip('\n').split('\t')
        if len(p) >= 5 and p[0].split('-')[0] in L: T.setdefault(p[0].split('-')[0], {})[p[0]] = (float(p[2][4:]), float(p[3][4:]), float(p[1][:-1]), p[4])
def gap(path):  # the longest silence inside the take
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(path), '-af', 'silencedetect=n=-38dB:d=0.3', '-f', 'null', '-'], capture_output=True, text=True).stderr
    with wave.open(str(path)) as w: end = w.getnframes() / w.getframerate()
    s = [float(x) for x in re.findall(r'silence_start: (-?[\d.]+)', r)]; e = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', r)]
    return max([b - a for a, b in zip(s, e) if a > .05 and b < end - .05] or [0])
PREFER = {'f2': 'f2-take2', 'f5': 'f5-take2', 'h2': 'h2-take1', 'h4': 'h4-take1'}  # a key word is clearer there (read from the transcripts, 17.12.2026)
tm, bad = {}, []
for k in L:
    c = []
    for n, (sim, wps, d, text) in T.get(k, {}).items():
        f = H / 'takes' / f'{n}.wav'
        if f.exists(): g = gap(f); c.append((sim - max(0, abs(wps - 2.2) - .35) * .12 - max(0, g - .85) * .2, n, sim, wps, g, d, text))
    if not c: bad.append(k); continue
    s, n, sim, wps, g, d, text = next((x for x in c if x[1] == PREFER.get(k)), max(c)); shutil.copy(H / 'takes' / f'{n}.wav', H / 'chosen' / f'{k}.wav'); tm[k] = d
    flag = sim < .93 or not 1.6 <= wps <= 2.9 or g > 1.1
    if flag: bad.append(k)
    print(f'{"CHECK " if flag else ""}{n} sim={sim:.2f} wps={wps:.1f} gap={g:.2f} {d:.1f}s', ('\n   said: ' + text + '\n   text: ' + L[k]['say']) if sim < .985 else '')
(H / 'timing.json').write_text(json.dumps(tm)); print('seconds', round(sum(tm.values())), 'again:', ' '.join(bad))
