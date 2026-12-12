import fs from 'node:fs';
import path from 'node:path';
const base='content', root=path.join(base,'01 - Recetas');
const read=p=>fs.readFileSync(p,'utf8');
const write=(p,s)=>fs.writeFileSync(p,s,'utf8');
const cats=fs.readdirSync(root,{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>x.name);
const counts={};
for(const cat of cats){
 const dir=path.join(root,cat);
 counts[cat]=fs.readdirSync(dir).filter(f=>f.endsWith('.md')&&f.toLowerCase()!=='index.md')
 .filter(f=>!/^[ \t]*draft:[ \t]*true[ \t]*$/m.test(read(path.join(dir,f)))).length;
}
const total=Object.values(counts).reduce((a,b)=>a+b,0);
function collectionCount(file){
 const s=read(path.join(base,file));
 return new Set([...s.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map(m=>m[1])).size;
}
const favorites=collectionCount('Favoritas.md');
const toTry=collectionCount('Por probar.md');
let home=read(path.join(base,'index.md'));
home=home.replace(/(\[\[01 - Recetas\/index\|🍲 Recetas)(?:\s*\(\d+\))?(\]\])/g,(_m,a,b)=>a+' ('+total+')'+b)
 .replace(/(\[\[Favoritas\|❤️ Favoritas)(?:\s*\(\d+\))?(\]\])/g,(_m,a,b)=>a+' ('+favorites+')'+b)
 .replace(/(\[\[Por probar\|🍽️ Por probar)(?:\s*\(\d+\))?(\]\])/g,(_m,a,b)=>a+' ('+toTry+')'+b);
write(path.join(base,'index.md'),home);
let portal=read(path.join(root,'index.md'));
for(const [cat,n] of Object.entries(counts)){
 const prefix='[[01 - Recetas/'+cat+'/index|';
 portal=portal.split('\n').map(line=>line.includes(prefix)?line.replace(/(?:\s*\(\d+\))?(\]\])/,(_m,end)=>' ('+n+')'+end):line).join('\n');
}
write(path.join(root,'index.md'),portal);
let removed=0;
for(const cat of cats){
 const dir=path.join(root,cat);
 for(const filename of fs.readdirSync(dir).filter(f=>f.endsWith('.md')&&f.toLowerCase()!=='index.md')){
  const p=path.join(dir,filename), original=read(p);
  // Remove the AI disclosure *caption*, not the image or provenance metadata.
  const updated=original.replace(/^> \[!note\] Imagen de referencia\r?\n(?:>[^\r\n]*(?:\r?\n|$))+/gmi,()=>{removed++;return '';});
  // Remove italic AI-image captions such as those under the chili photograph.
  const withoutItalicAiCaption = updated.replace(/^\s*\*Ilustraci[oÃ³]n generada con IA[^\r\n]*\*\s*$/gmi, '');
  if(withoutItalicAiCaption!==original)write(p,withoutItalicAiCaption);
 }
}
console.log('El Completo — recipe counts:',JSON.stringify({total,favorites,toTry,categories:counts,AI_captions_removed:removed},null,2));

/* EL_COMPLETO_COLECCIONES_ILUSTRADAS_V1
 * Publish collection links as recipe-card galleries, reusing category thumbnails.
 * The repository's Por probar.md / Favoritas.md remain simple Obsidian link lists.
 */
function collectCategoryCards(source, cards) {
  const cardPattern = /^-[ \t]+!\[\[([^\]\r\n]+)\]\][ \t]*\r?\n[ \t]*\[\[([^\]|\r\n]+)(?:\|[^\]\r\n]+)?\]\]([^\r\n]*)/gm;
  for (const m of source.matchAll(cardPattern)) {
    cards.set(m[2].trim(), { image: m[1], badges: m[3].trim() });
  }
  const textPattern = /^-[ \t]+\[\[([^\]|\r\n]+)(?:\|[^\]\r\n]+)?\]\]([^\r\n]*)/gm;
  for (const m of source.matchAll(textPattern)) {
    const name = m[1].trim();
    if (!cards.has(name)) cards.set(name, { image: null, badges: m[2].trim() });
  }
}
function renderCollectionCards(names, cards, published, fallbackImage) {
  const missing = names.filter(name => !published.has(name));
  if (missing.length) throw new Error('Collection references missing or draft recipes: ' + missing.join('; '));
  return names.map(name => {
    const card = cards.get(name) || { image: null, badges: '' };
    const image = card.image || fallbackImage;
    const badges = card.badges ? ' ' + card.badges : '';
    const label = card.image ? '' : ' <span class="el-completo-foto-pendiente">Fotograf\u00eda pendiente</span>';
    return '- ![[' + image + ']]  \n  [[' + name + ']]' + badges + label;
  });
}
const collectionCards = new Map();
const publishedRecipes = new Set();
// Same verified identity image as the recent-recipes gallery.
const fallbackImage = 'El Completo - Icono.png';
for (const category of cats) {
  const categoryDir = path.join(root, category);
  for (const filename of fs.readdirSync(categoryDir).filter(f => f.endsWith('.md') && f.toLowerCase() !== 'index.md')) {
    if (!/^[ \t]*draft:[ \t]*true[ \t]*$/m.test(read(path.join(categoryDir, filename)))) {
      publishedRecipes.add(path.basename(filename, '.md'));
    }
  }
  const categoryIndex = path.join(categoryDir, 'index.md');
  if (fs.existsSync(categoryIndex)) collectCategoryCards(read(categoryIndex), collectionCards);
}
for (const collection of ['Por probar.md', 'Favoritas.md']) {
  const target = path.join(base, collection);
  let md = read(target);
  if (/^## Recetas ilustradas \(/m.test(md)) continue;
  const linkPattern = /^-\s+\[\[([^\]|\r\n]+)(?:\|[^\]\r\n]+)?\]\][ \t]*$/gm;
  const names = [...md.matchAll(linkPattern)].map(m => m[1].trim());
  if (names.length === 0) continue;
  if (names.some(name => !collectionCards.get(name)?.image) &&
      !fs.existsSync(path.join(base, '03 - Recursos', 'Identidad visual', fallbackImage))) {
    throw new Error('Falta el icono publico de respaldo.');
  }
  const output = renderCollectionCards(names, collectionCards, publishedRecipes, fallbackImage);
  md = md.replace(linkPattern, '').trimEnd();
  md += `\n\n## Recetas ilustradas (${names.length})\n\n${output.join('\n\n')}\n`;
  write(target, md);
  console.log(`El Completo: ${collection} => ${names.length} tarjetas con miniaturas`);
}
