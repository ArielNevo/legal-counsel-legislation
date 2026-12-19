"""Pictures for the three story films. Each film has the look of one film in Ariel Nevo's series on humanity in the age of AI:
a tender 3D animation, a hand-painted 2D one, and a quiet photographic one. python3 video/art/mk.py [ids…]"""
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
H = Path(__file__).resolve().parent; T = Path.home() / "קלוד קוד פרויקטים/עיצובים - טיוטה/tools/ai-media/gen_image.py"
NO = (" One warm golden light runs through every picture of the film. Whole heads in the frame, important things away from the edges, calm darker space in the lower third. Modern Israel. "
      "Absolutely no text, letters, numbers, logos, flags, emblems, national or religious symbols, watermarks or borders. Nobody looks ridiculous, helpless or threatening. Landscape 16:9 film frame.")
LOOK = {
 "h": "STYLE (apply exactly): original heartwarming premium 3D character animation film still, soft hand-made textures, expressive eyes, gentle amber lamp light against deep blue evening, shallow depth of field, cosy lived-in rooms." + NO,
 "f": "STYLE (apply exactly): original hand-painted 2D animation film still, visible gouache brush texture, clean expressive line, rich navy night and warm amber light, tender and quiet, like a frame of a classic European animated feature." + NO,
 "n": "STYLE (apply exactly): original cinematic photographic film still, quiet and monumental, deep navy and warm gold palette, natural light, fine film grain, real believable people, dignified." + NO}
MAN = "a man of about 75 with short white hair, white moustache, round glasses and a brown knitted cardigan"
MOM = "a mother of about 36 with shoulder-length dark wavy hair and a dark red sweater"; KIDS = "a girl of about 9 with a braid and a boy of about 5 with curly hair"
WOM = "a woman of about 45 with short dark curly hair, a mustard scarf and a navy coat, who uses a modern active manual wheelchair"
S = {
 "h1": f"Golden hour in an old, loved apartment living room. {MAN} stands by a door frame with many small pencil marks of growing children and touches one of them with a tender smile. Books, plants, framed faceless family photographs, an armchair.",
 "h2": f"Evening, the same apartment. {MAN} sits at his dining table, holding a pen above a blank contract and hesitating. Across the table sits a polite well-dressed woman of about 40, a property developer, and between them stands a small white model of a new apartment building. No villain, just two unequal sides.",
 "h3": f"Night. {MAN} stands alone at his window, seen from the side, and looks out over the quiet old apartment blocks with their laundry lines and water heaters; his face is reflected softly in the glass. A cup of tea steams on the sill.",
 "h4": "Late evening in a plain government office with tall shelves of files: a woman lawyer of about 50 with grey-streaked tied-back hair sits at a wooden desk, reading with deep attention; from the open file in front of her rises a soft golden light that flows out of the window toward the apartment houses of the city.",
 "h5": f"Morning light. {MAN} and his grown daughter of about 45 with dark hair sit close at the dining table; on the table glow three small model homes made of warm golden light: a home with a garden and benches, a small flat, and a new building. He points at one of them, thoughtful and calm. She listens to him.",
 "h6": f"Bright soft day. {MAN} stands on a balcony with flower pots and looks out, upright and at peace, one hand on the rail; a new leafy street with people and trees below.",
 "f1": f"Dusk. {MOM}, a father of about 38 with a short beard and a grey jacket, {KIDS}, stand with two suitcases and a backpack in the doorway of a small unfamiliar hotel room with a lamp on. The girl holds the hand of the boy. Tired but together.",
 "f2": f"Night in the small hotel room. {MOM} sits on the edge of the bed and looks at her phone, its light on her worried face; behind her the two children sleep under one blanket.",
 "f3": "A symbolic picture: a stream of small golden lights flows through a blue night street toward one small house with a lit window, and is stopped in front of it by a tall closed iron gate. No people.",
 "f4": "A plain committee meeting room in the evening: a professional woman of about 45 with straight brown hair tied back, glasses and a navy jacket stands at a long table and presents a page to six seated women and men of varied ages in work clothes, who listen. Above the open papers a soft dome of golden light takes shape, like an open umbrella. The family from the attached picture does NOT appear here; take only the painting style and the colours from it.",
 "f5": "The same symbolic blue night street: the tall iron gate now stands open, a soft dome of golden light arches over the path, and the stream of small golden lights reaches the small house, whose door and windows glow. No people.",
 "f6": f"Warm evening. {MOM}, a father of about 38 with a short beard, {KIDS} sit around a small table with bread, soup and fruit in a simple room; the boy laughs, the mother breathes out and smiles.",
 "n1": f"Early morning. {WOM} waits at the foot of a wide stone staircase in front of a plain modern public office building, seen from behind and a little to the side; the glass door is at the top of the steps. She sits upright. The steps are between her and the door.",
 "n2": f"Close three-quarter portrait of {WOM}: she looks up at something above the frame, calm and determined; one hand rests on the push rim of the wheel. Soft morning light.",
 "n3": "Night in a plain government meeting room: five women and men of varied ages and backgrounds, one with a white cane leaning on the chair and one with a hearing aid, work together around a table full of open files, under a warm lamp. Concentrated, quiet, equal.",
 "n4": "Daylight, the entrance of a public office building. A woman inspector of about 40 in plain clothes kneels and measures the height of a door threshold with a tape measure; a man of about 55 beside her writes in a notebook. Respectful and precise.",
 "n5": "Golden hour, the stone staircase of the public office building now has a long gently sloping stone ramp with a handrail beside it; the low sun draws a line of gold along the whole ramp up to the open door. No people.",
 "n6": f"Interior, bright hall of a public office building, seen from inside toward wide open glass doors full of golden light: {WOM} comes in through the doors on her own, facing the camera, with a small confident smile; other visitors move around naturally."}
def one(k):
    o = H / "img" / k; ref = H / "img" / (("h1" if k[0] == "h" else "f1" if k[0] == "f" else "n1") + ".png")
    p = H / "prompts" / f"{k}.txt"; keep = k[1] != "1" and k not in ("f3", "f5", "h4", "n3", "n4") and ref.exists()
    if k == "f5": ref = H / "img/f3.png"; keep = ref.exists()
    if k == "n5": ref = H / "img/n1.png"
    p.write_text(S[k] + " " + LOOK[k[0]] + (" The attached picture is from the same film: keep the same characters, faces, clothes, places and painting style." if keep else ""))
    r = subprocess.run([sys.executable, str(T), "chatgpt", "--prompt-file", str(p), "--out", str(o)] + (["--ref", str(ref)] if keep else []), capture_output=True, text=True, stdin=subprocess.DEVNULL)
    for x in (H / "img").glob(f"{k}-chatgpt.*"): x.rename(H / "img" / f"{k}.png")
    return k, (r.stdout + r.stderr).strip().splitlines()[-1][:200]
ids = sys.argv[1:] or [k for k in S if not (H / "img" / f"{k}.png").exists()]
for part in ([k for k in ids if k[1] == "1" or k == "f3"], [k for k in ids if not (k[1] == "1" or k == "f3")]):
    with ThreadPoolExecutor(3) as ex:
        for k, m in ex.map(one, part): print(k, m, flush=True)
