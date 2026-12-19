"""Animate the pictures of the three story films with LTX (local app, LTX Desktop Remote), one shot at a time under the shared heavy lock.
~/AI-Studio/.venv/bin/python video/clips.py [ids…] [--force]  -> clips/<id>.mp4, clips/<id>/0001.jpg…, clips/clips.json"""
import json, os, subprocess, sys, time, zlib
from pathlib import Path
sys.path.insert(0, str(Path.home() / 'AI-Studio/adapters'))
from aistudio.ltx import LtxRemoteClient
from aistudio.heavy_lock import heavy_job
H = Path(__file__).resolve().parent; CL = H / 'clips'; CL.mkdir(exist_ok=True); FF = str(Path.home() / 'AI-Studio/bin/ffmpeg')
A = ' Warm 3D animated feature film, soft lamp light, characters keep their exact design and faces, gentle subtle acting, smooth slow motion, one continuous shot. Nobody new enters. No text.'
D = ' Hand-painted 2D animated film, visible gouache texture, warm light, characters keep their exact design and faces, restrained subtle acting, slow motion, one continuous shot. Nobody new enters. No text.'
B = ' Cinematic film at golden hour, natural subtle human motion, shallow depth of field, slow and dignified, one continuous shot. Nobody new enters. No text.'
NEG = 'camera shake, cut, morphing, extra limbs, extra fingers, distorted face, melting, blurry, text, letters, subtitles, flicker, fast motion, logo, watermark'
S = {
 'h1': (6, 'static', 'The old man slowly moves his finger down along the pencil marks on the door frame and smiles with a memory, then blinks. Leaves move a little outside the window.' + A),
 'h2': (6, 'static', 'The old man holds the pen still above the empty page, hesitates, and looks slowly from the small white model building to the woman. She waits patiently with her hands folded and nods slightly.' + A),
 'h3': (8, 'static', 'The old man leans on the window sill and looks out into the evening, breathes, blinks slowly, thinking. Steam rises from the cup. The reflection in the glass moves with him.' + A),
 'h4': (8, 'static', 'The woman reads the glowing open book with attention, her eyes move slowly along the page. The thread of golden light rises from the book and flows gently through the window towards the houses, where windows light up.' + A),
 'h5': (5, 'static', 'The old man moves his pointing finger slowly above the three small glowing models, considering; the young woman watches him warmly and smiles. The light of the models pulses gently.' + A),
 'h6': (8, 'static', 'The old man stands calmly at the balcony railing, breathes in, and smiles softly as he looks over the street. Leaves and flowers move in a light breeze, people walk far below.' + A),
 'f1': (6, 'static', 'The family stands still in the doorway of the strange room and looks around slowly. The mother breathes out, the small boy moves closer to his father. The lamp glows.' + D),
 'f2': (8, 'static', 'The mother looks at the phone, its blue light on her face, then closes her eyes for a moment and looks again. The two children sleep and breathe slowly behind her. The curtain moves a little.' + D),
 'f3': (5, 'static', 'The stream of golden sparks flows slowly along the street and stops in front of the closed iron gate, where the sparks gather and flicker. The gate stays closed. Leaves move in the night wind.' + D),
 'f4': (8, 'static', 'The standing woman with glasses speaks calmly and turns the page in her hand slightly towards the others; the people around the table listen and one nods. The golden dome of light above them glows gently.' + D),
 'f5': (6, 'static', 'The gate is open and the stream of golden sparks flows slowly through it along the path to the door of the house. The dome of light above the house glows softly. Leaves move in the night wind.' + D),
 'f6': (6, 'static', 'The family eats together at the table; the small boy laughs, the father looks at him and smiles, steam rises from the bowls. The lamp glows warmly.' + D),
 'n1': (6, 'static', 'The woman in the wheelchair sits still in front of the long stairs and slowly lifts her head towards the entrance. Her scarf and hair move a little in the wind. Leaves tremble.' + B),
 'n2': (8, 'static', 'Close portrait: the woman in the wheelchair looks up at the entrance, breathes, blinks, and her expression becomes determined. Her hair and scarf move slightly in the wind.' + B),
 'n3': (8, 'static', 'Five people work late around the table under one lamp; one turns a page, another points at a line, the others think and look at the papers. Small calm movements.' + B),
 'n4': (8, 'static', 'The woman kneeling measures the height of the step at the glass door with a yellow tape, the man beside her writes in his notebook and looks at the step. Light moves through the leaves.' + B),
 'n5': (5, 'static', 'Golden hour light slides slowly along the new ramp and its handrail beside the stairs; shadows of leaves move on the stone. The doors at the top glow. Nobody is there.' + B),
 'n6': (5, 'static', 'The woman in the wheelchair rolls slowly forward through the wide open doors into the bright hall and smiles softly. People walk calmly by in the background.' + B),
}
jf = CL / 'jobs.json'; jobs = json.loads(jf.read_text()) if jf.exists() else {}; cf = CL / 'clips.json'; force = '--force' in sys.argv; only = [a for a in sys.argv[1:] if not a.startswith('--')]
c = LtxRemoteClient()
for k, (d, cam, text) in S.items():
    out = CL / f'{k}.mp4'
    if (only and k not in only) or (out.exists() and not force): continue
    t0 = time.time()
    with heavy_job(f'legal counsel film {k}', wait_seconds=12 * 3600):
        inp = CL / f'.{k}.jpg'; subprocess.run([FF, '-v', 'error', '-y', '-i', str(H / f'art/img/{k}.png'), '-vf', 'scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080', '-q:v', '2', str(inp)], check=True)
        p = c.build_i2v_params(prompt=text, resolution='720p', duration=d, fps=24, aspect_ratio='16:9', camera_motion=cam, seed=zlib.crc32(k.encode()) % 100000 + (int(time.time()) % 97 if force else 0), negative_prompt=NEG)
        g = c._json('POST', '/api/generations/image-to-video', {'params': p, 'inputs': {'startFrame': {'assetId': c.upload_image(inp)['id']}}}); jobs[k] = {'id': g['id'], 'seed': p.get('seed')}; jf.write_text(json.dumps(jobs, indent=1))
        f = c.wait(g['id'])
        if f.status != 'succeeded': print('FAIL', k, f.status, f.raw.get('error'), flush=True); continue
        c.download_output(g['id'], out)
    dr = CL / k; dr.mkdir(exist_ok=True)
    for x in dr.glob('*.jpg'): x.unlink()
    subprocess.run([FF, '-v', 'error', '-y', '-i', str(out), '-vf', 'scale=1920:1080:flags=lanczos', '-q:v', '2', str(dr / '%04d.jpg')], check=True)
    n = json.loads(cf.read_text()) if cf.exists() else {}; n[k] = len(list(dr.glob('*.jpg'))); cf.write_text(json.dumps(n)); print('ok', k, n[k], 'frames', round(time.time() - t0), 's', flush=True); time.sleep(15)
