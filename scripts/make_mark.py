L="M50 3C45 11.5 31 14.5 20.5 18.4C11 22 7 27 6.6 35C5.2 66 16.5 88 50 105V97C22.5 82 12.8 63 13.4 36.5C13.6 30 16 26.6 22 24C33 19.2 45.5 15 50 3Z"
R="M50 3C55 11.5 69 14.5 79.5 18.4C89 22 93 27 93.4 35C94.8 66 83.5 88 50 105V97C77.5 82 87.2 63 86.6 36.5C86.4 30 84 26.6 78 24C67 19.2 54.5 15 50 3Z"
B="M28.6 39.2C36 37.4 42 41.6 50 41.6S64 37.4 71.4 39.2A2.55 2.55 0 0 1 71.2 44.3C61.5 44 54.6 48.6 54.2 59C53.8 71.5 56.6 79.4 62 83.4A1.2 1.2 0 0 1 61.3 85.6H38.7A1.2 1.2 0 0 1 38 83.4C43.4 79.4 46.2 71.5 45.8 59C45.4 48.6 38.5 44 28.8 44.3A2.55 2.55 0 0 1 28.6 39.2Z"
def pans(sw=2.3):
    return "".join(f'<path d="M{x-6.4} 60.4L{x} 43.4L{x+6.4} 60.4" fill="none" stroke="url(#{g})" stroke-width="{sw}" stroke-linejoin="round"/><path d="M{x-8.6} 60.2H{x+8.6}A8.6 7.4 0 0 1 {x-8.6} 60.2Z" fill="url(#{g})"/>' for x,g in((29,"b"),(71,"c")))
def svg(dark=False,small=False):
    a=dict(l=("#0b3f9e","#1d55c4","#7a47cd"),r=("#18d3e6","#2f8fdd","#7a47cd"),b=("#1450b8","#2766d6"),c=("#2b62cf","#7a48cc"),h=("#ffc84a","#f2a21b"))
    if dark: a=dict(l=("#5f9bff","#4f7df5","#ac80ff"),r=("#4fe6f3","#5fb4ff","#ac80ff"),b=("#8fb6ff","#6f9cff"),c=("#86aeff","#b48cff"),h=("#ffd56b","#f8b133"))
    st=lambda c:"".join(f'<stop offset="{i/(len(c)-1):g}" stop-color="{x}"/>' for i,x in enumerate(c))
    d=f'<defs><linearGradient id="l" gradientUnits="userSpaceOnUse" x1="30" y1="5" x2="40" y2="104">{st(a["l"])}</linearGradient><linearGradient id="r" gradientUnits="userSpaceOnUse" x1="70" y1="8" x2="62" y2="104">{st(a["r"])}</linearGradient><linearGradient id="b" gradientUnits="userSpaceOnUse" x1="26" y1="40" x2="74" y2="84">{st(a["b"])}</linearGradient><linearGradient id="c" gradientUnits="userSpaceOnUse" x1="62" y1="50" x2="80" y2="68">{st(a["c"])}</linearGradient><linearGradient id="h" gradientUnits="userSpaceOnUse" x1="44" y1="22" x2="56" y2="36">{st(a["h"])}</linearGradient></defs>'
    if small:
        p="".join(f'<path d="M{x} 42V58" stroke="url(#{g})" stroke-width="4.4"/><path d="M{x-10} 57H{x+10}A10 10 0 0 1 {x-10} 57Z" fill="url(#{g})"/>' for x,g in((28.5,"b"),(71.5,"c")))
        body='<path d="M27 36.6H73A3.4 3.4 0 0 1 73 43.4C62 43.4 56.6 48 56.4 58C56.2 70 59 78 65 84V87H35V84C41 78 43.8 70 43.6 58C43.4 48 38 43.4 27 43.4A3.4 3.4 0 0 1 27 36.6Z" fill="url(#b)"/>'
        return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 108">{d}<path d="{L}" fill="url(#l)" stroke="url(#l)" stroke-width="1.6"/><path d="{R}" fill="url(#r)" stroke="url(#r)" stroke-width="1.6"/>{body}{p}<circle cx="50" cy="26.4" r="8" fill="url(#h)"/></svg>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 108">{d}<path d="{L}" fill="url(#l)"/><path d="{R}" fill="url(#r)"/><path d="{B}" fill="url(#b)"/>{pans()}<circle cx="50" cy="30.6" r="6.9" fill="url(#h)"/></svg>'
if __name__=="__main__":
    import os;o=os.path.dirname(os.path.abspath(__file__))
    for n,k in(("full",{}),("dark",dict(dark=True)),("small",dict(small=True)),("small-dark",dict(small=True,dark=True))): open(f"{o}/{n}.svg","w").write(svg(**k))
    open(o+"/sheet.html","w").write('<body style="margin:0;display:grid;grid-template-columns:1fr 1fr;width:1400px">'+"".join(f'<div style="background:{bg};padding:30px;display:flex;align-items:center;gap:26px"><img src="{f}.svg" height="420">'+"".join(f'<img src="{q}.svg" height="{h}">' for q,h in((f,120),(f,56),(s,40),(s,28),(s,18)))+'</div>' for bg,f,s in(("#fff","full","small"),("#0c1f34","dark","small-dark"))))
