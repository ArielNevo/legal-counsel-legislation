"""narration/lines-*.tsv (pointed, for the voice) -> narration/lines.tsv and narration/lines.json: the spoken text, for timing, and the caption text, in ordinary spelling."""
import json, pathlib, re
H = pathlib.Path(__file__).parent / 'narration'
CAP = [('כול', 'כל'), ('לכול', 'לכל'), ('אלפיים עשרים וארבע', '2024'), ('אלפיים עשרים ושלוש', '2023'), ('אלפיים עשרים וחמש', '2025'), ('אלפיים עשרים ושש', '2026'), ('משלושת אלפים', 'מ־3,000'), ('הבנין', 'הבניין'), ('זכיות', 'זכויות')]
src = (H / 'lines-screens.tsv').read_text('utf8') + (H / 'lines-stories.tsv').read_text('utf8'); (H / 'lines.tsv').write_text(src, 'utf8'); o = {}
for l in src.splitlines():
    if not l.strip(): continue
    k, t = l.split('\t'); raw = re.sub('[֑-ֽֿ-ׇ]', '', t).strip(); c = raw
    for a, b in CAP: c = re.sub(r'(?<![א-ת])' + a + r'(?![א-ת])', b, c)
    o[k] = {'say': raw, 'cap': c}
(H / 'lines.json').write_text(json.dumps(o, ensure_ascii=False, indent=1), 'utf8'); print(*(f'{k} {v["cap"]}' for k, v in o.items()), sep='\n')
