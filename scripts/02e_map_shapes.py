"""The outline of the country and its regions → data/shapes.json (run once, after 02d_places.py)

Local authorities: the Survey of Israel, open feature service of GovMap. That layer has no authorities of Judea and Samaria,
so the outline of that region is the public-domain one of Natural Earth, fitted to the official layer along the shared line.
A region of an authority is the region of the localities inside it. The lines are a drawing for orientation, not a legal map.
"""
import json, importlib.util
from collections import Counter
from pathlib import Path
import shapely
from shapely.geometry import Polygon, MultiPolygon, Point, shape
from shapely.ops import polygonize, unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parent.parent; RAW = ROOT / "raw/places"
spec = importlib.util.spec_from_file_location("places", ROOT / "scripts/02d_places.py"); pl = importlib.util.module_from_spec(spec); spec.loader.exec_module(pl)
parts = lambda g: [p for p in (g.geoms if hasattr(g, "geoms") else [g]) if p.geom_type == "Polygon"]


def main():
    P, _ = pl.gazetteer(); pts = [(Point(p["xy"]), p["r"]) for p in {v["n"]: v for v in P.values()}.values() if p["xy"]]
    tree = STRtree([a for a, _ in pts]); reg = [[] for _ in pl.REG]
    for a in json.load(open(RAW / "authorities.json", encoding="utf-8")):
        g = Polygon(a["rings"][0], a["rings"][1:]).buffer(0)
        if g.is_empty: continue
        inside = Counter(pts[i][1] for i in tree.query(g) if pts[i][1] != 6 and g.contains(pts[i][0]))
        if inside: r = inside.most_common(1)[0][0]
        else:
            c = g.representative_point(); r = min((q for q in pts if q[1] != 6), key=lambda q: q[0].distance(c))[1]
        reg[r].append(g)
    reg = [unary_union(x).buffer(.0004).buffer(-.0004) if x else Polygon() for x in reg]
    il, pa = [shape(g) for g in json.load(open(RAW / "naturalearth.json"))]
    west = max(parts(pa), key=lambda p: p.area); official = unary_union(reg[:6])
    land = unary_union([official, west]).buffer(.012).buffer(-.012)      # closes the slivers between the two sources
    land = unary_union([Polygon(p.exterior) for p in parts(land) if p.area > 2e-4])
    js = land.difference(official).intersection(west.buffer(.03)); js = unary_union([p for p in parts(js.buffer(-.002).buffer(.002)) if p.area > 5e-3]); reg[6] = js
    out, taken = [], Polygon()      # no region overlaps another
    for r in reg: g = r.difference(taken).intersection(land); out.append(unary_union([p for p in parts(g) if p.area > 3e-5])); taken = unary_union([taken, g])
    gaps = [p for p in parts(land.difference(unary_union(out))) if p.area > 1e-6]
    for p in gaps:
        b = p.buffer(.0005); i = max(range(7), key=lambda k: out[k].intersection(b).area); out[i] = unary_union([out[i], p.buffer(.00005)])
    # one net of shared lines: every face belongs to one region, so simplifying opens no gaps
    grid = [shapely.set_precision(g, .0005) for g in out]
    faces = list(polygonize(unary_union([g.boundary for g in grid]))); own = [[] for _ in grid]
    for f in faces:
        c = f.representative_point(); k = next((i for i, g in enumerate(grid) if g.contains(c)), None)
        if k is None and land.contains(c): k = max(range(7), key=lambda i: grid[i].buffer(.002).intersection(f.buffer(.002)).area)
        if k is not None: own[k].append(f)
    simple = shapely.coverage_simplify([shapely.coverage_union_all(x) for x in own], .012)
    data = [[[[round(x, 4), round(y, 4)] for x, y in p.exterior.coords] for p in sorted(parts(g), key=lambda p: -p.area) if p.area > 1.2e-4] for g in simple]
    json.dump(data, open(ROOT / "data/shapes.json", "w"))
    for n, g, d in zip(pl.REG, simple, data): print(n, "km²", round(g.area * 111.2 * 111.2 * .853), "polygons", len(d), "points", sum(map(len, d)))
    print("outside every region:", [k for k, (x, r) in {v["n"]: (v["xy"], v["r"]) for v in P.values() if v["xy"]}.items() if not simple[r].buffer(.02).contains(Point(x))][:60])


if __name__ == "__main__": main()
