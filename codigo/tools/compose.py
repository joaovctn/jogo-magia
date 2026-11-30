# Monta módulos a partir das seções do arquivo antigo, com ajustes pontuais.
import re
P=lambda n: open(f'_parts/{n}.js',encoding='utf-8').read()
def sub(s,a,b,cnt=1):
    assert s.count(a)==cnt,(a[:70],s.count(a)); return s.replace(a,b)
def write(path,head,body): open('src/'+path,'w',encoding='utf-8').write(head.rstrip()+'\n// @auto-export\n'+body)
S_VARS=['score','shake','screenFlash','playing','stroke','fistTime','lastSlash']
def st(s,names=S_VARS):
    for n in names: s=re.sub(r'(?<![\.\w$])'+n+r'\b(?!\s*:)', 'S.'+n, s)
    return s

write('world/noise.js','// Ruído procedural (puro: roda também nos workers)',P('noise'))

m=P('map')
m+='''
// ---------- cor do terreno (pura, calculada nos workers) ----------
const hexLin = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map(c => { c /= 255; return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }); };
const COL = Object.fromEntries(Object.entries({
  grassA: '#4c7429', grassB: '#73923a', dry: '#9b9551', forest: '#38581f', dirt: '#7a6145', sand: '#c4b384', rock: '#7a766d',
  snow: '#eef3f7', mud: '#4a4232', field: '#b39a4c', fieldDark: '#7d6a35'
}).map(([k, v]) => [k, hexLin(v)]));
const mix = (c, b, t) => { c[0] += (b[0] - c[0]) * t; c[1] += (b[1] - c[1]) * t; c[2] += (b[2] - c[2]) * t; };
// devolve [r, g, b, rocha] em cores lineares
function terrainColor(x, z, h, ny) {
  const c = [...COL.grassA];
  mix(c, COL.grassB, fbm(x * .03, z * .03, 3));
  mix(c, COL.dry, smooth(.56, .75, fbm(x * .01 + 50, z * .01, 3)) * .8);
  mix(c, COL.forest, smooth(.45, .62, forestN(x, z)) * .7);
  const f = fieldAt(x, z);
  if (f) { mix(c, COL.field, .9); mix(c, COL.fieldDark, (.5 + .5 * Math.sin(f.lx * 2.6)) * .4); }
  mix(c, COL.dirt, (1 - smooth(2.5, 5.5, roadDist(x, z))) * .9);
  const rv = riverQuery(x, z);
  if (rv) { const wet = 1 - smooth(rv.w * .45, rv.w * 1.05, rv.d); mix(c, COL.mud, wet); mix(c, COL.sand, (1 - smooth(rv.w * .9, rv.w * 1.5, rv.d)) * (1 - wet) * .55); }
  const lk = nearLake(x, z);
  if (lk > 0) { mix(c, COL.mud, (1 - smooth(WATER - 1, WATER + .6, h)) * lk); mix(c, COL.sand, (1 - smooth(WATER + .6, WATER + 2.2, h)) * smooth(WATER - 1, WATER + .6, h) * lk); }
  const rock = Math.max(smooth(.86, .68, ny), smooth(85, 115, h));
  mix(c, COL.rock, rock * .8);
  mix(c, COL.snow, smooth(125, 150, h) * smooth(.62, .8, ny));
  return [c[0], c[1], c[2], rock];
}
// ---------- grade do chão de 4 m ----------
const GF = 4, GN = SIZE / GF, F_ROAD = 1, F_WATER = 2, F_BUILD = 4, F_FIELD = 8, F_BURN = 16;
function groundFlag(x, z, h) {
  let f = 0;
  if (roadDist(x, z) < 3.4) f |= F_ROAD;
  const r = riverQuery(x, z);
  if ((r && r.d < r.w * .8) || (nearLake(x, z) > 0 && h < WATER + .6)) f |= F_WATER;
  if (fieldAt(x, z)) f |= F_FIELD;
  return f;
}
const CH = 200, NC = SIZE / CH;
'''
write('world/mapdata.js','// Dados do mapa e funções de altura/cor: puros, sem three.js, para rodar nos workers',m)

t=P('textures')
write('core/textures.js','// Texturas geradas por código (nenhuma imagem baixada)',t)

mt=P('materials')+'\n'+P('geometry')
write('core/materials.js','// Materiais, geometrias com UV em metros e o "Kit" que junta peças',mt)

th=P('things')
th=sub(th,'let score = 0;\n','')
th=sub(th,'const distXZ = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);\n','')
th+='''function claim(t) {
  if (t.dead) return null;
  t.dead = true;
  const i = things.indexOf(t); if (i >= 0) { things[i] = things[things.length - 1]; things.pop(); }
  hashRemove(t); t.onDestroy?.();
  S.score += t.kind === 'building' ? 25 : t.kind === 'tree' ? 2 : 1;
  return t.take();
}
'''
write('world/things.js','// Objetos destrutíveis: busca espacial (hash) e agrupamento de malhas',th)

b=P('buildings')
write('world/buildings.js','// Construções: casas, castelos, igreja, celeiros, pontes...',b)

v=P('kinds')+'\n'+P('trees')+'\n'+P('grass')
write('world/vegetation.js','// Vegetação e objetos instanciados: árvores com 2 níveis de detalhe, grama e trigo',v)

write('world/water.js','// Lago e rios',P('water'))
write('world/life.js','// Vida no cenário: nuvens, pássaros e ovelhas',P('life'))

w=P('world')
i=w.index('  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { // grade do chão'); j=w.index('  // pontes onde as estradas cruzam os rios')
w=w[:i]+w[j:]
write('world/world.js','// Monta o mundo: vilas, fazendas, castelos, árvores',w)

write('fx/particles.js','// Partículas (fogo, faíscas, fumaça) e luzes de explosão',st(P('particles')))

d=P('destruction')
i=d.index('function claim(t) {'); j=d.index('function throwDebris')
d=d[:i]+d[j:]
sp=P('spells'); i=sp.index('const capHot'); cut=sp[i:]
d+='\n'+cut
write('fx/destruction.js','// Destruição: destroços, quedas, cortes com tampa e física dos pedaços',st(d))

a=P('audio')
a=sub(a,"$('sound').textContent = SFX.on ? '🔊 Som' : '🔇 Mudo';\n","")
a=re.sub(r"\$\('sound'\)\.onclick = .*\n","",a)
write('core/audio.js','// Som gerado na hora com Web Audio (sem arquivos de áudio)',a)
print('ok')
