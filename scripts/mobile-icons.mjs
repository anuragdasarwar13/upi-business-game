import sharp from 'sharp';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)),'..');
const svg = await readFile(resolve(root,'mobile/icon.svg'));
const icon = await sharp(svg).resize(1024,1024).removeAlpha().png().toBuffer();
const foregroundSvg = svg.toString().replace(/<path fill="url\(#bg\)"[^>]*\/>/,'')
  .replace(/<path fill="#fff"[^>]*\/>/,'');
const fg = await sharp(Buffer.from(foregroundSvg)).resize(688,688).png().toBuffer();
const res = resolve(root,'android/app/src/main/res');
for (const [density,scale] of Object.entries({mdpi:1,hdpi:1.5,xhdpi:2,xxhdpi:3,xxxhdpi:4})) {
  const dir = join(res,'mipmap-'+density);
  const size = Math.round(48*scale), canvas = Math.round(108*scale), inner = Math.round(canvas*0.68);
  const legacy = await sharp(icon).resize(size,size).png().toBuffer();
  await writeFile(join(dir,'ic_launcher.png'),legacy);
  await writeFile(join(dir,'ic_launcher_round.png'),legacy);
  await sharp(fg).resize(inner,inner).extend({top:Math.floor((canvas-inner)/2),bottom:Math.ceil((canvas-inner)/2),
    left:Math.floor((canvas-inner)/2),right:Math.ceil((canvas-inner)/2),background:'#00000000'})
    .png().toFile(join(dir,'ic_launcher_foreground.png'));
}
await writeFile(resolve(root,'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'),icon);
const splash = await sharp(icon).resize(850,850).png().toBuffer();
async function splashImage(path) {
  const meta = await sharp(path).metadata(), w = meta.width, h = meta.height;
  const side = Math.round(Math.min(w,h)*0.34);
  const mark = await sharp(splash).resize(side,side).png().toBuffer();
  const image = await sharp({create:{width:w,height:h,channels:3,background:'#302074'}})
    .composite([{input:mark,left:Math.floor((w-side)/2),top:Math.floor((h-side)/2)}]).png().toBuffer();
  await writeFile(path,image);
}
for (const dir of await readdir(res,{withFileTypes:true})) {
  if (dir.isDirectory() && dir.name.startsWith('drawable')) {
    const files = await readdir(join(res,dir.name));
    if (files.includes('splash.png')) await splashImage(join(res,dir.name,'splash.png'));
  }
}
const iosSplash = resolve(root,'ios/App/App/Assets.xcassets/Splash.imageset');
for (const file of await readdir(iosSplash)) if (file.endsWith('.png')) await splashImage(join(iosSplash,file));
const store = resolve(root,'store-assets');
await mkdir(store,{recursive:true});
await writeFile(join(store,'app-store-icon-1024.png'),icon);
await sharp(icon).resize(512,512).png().toFile(join(store,'play-store-icon-512.png'));
const glyphs = {V:'M0 0l18 48L36 0',Y:'M0 0l18 25L36 0M18 25v23',
  A:'M0 48L18 0l18 48M7 31h22',P:'M0 48V0h21c20 0 20 25 0 25H0',
  R:'M0 48V0h21c20 0 20 25 0 25H0m18 0 18 23'};
const word = [...'VYAPAR PAY'].map((c,i) => c === ' ' ? '' :
  `<path d="${glyphs[c]}" transform="translate(${i*45} 0)"/>`).join('');
const feature = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500">
<defs><linearGradient id="b"><stop stop-color="#21165e"/><stop offset="1" stop-color="#5744c9"/></linearGradient></defs>
<path fill="url(#b)" d="M0 0h1024v500H0z"/>
<g transform="translate(380 190) scale(1.3)" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">${word}</g>
<path d="M382 282h380" stroke="#ffda76" stroke-width="8" stroke-linecap="round"/>
<path fill="#ffb000" d="M0 482h1024v18H0z"/></svg>`);
await sharp(feature).composite([{input:await sharp(icon).resize(300,300).png().toBuffer(),left:45,top:85}])
  .png().toFile(join(store,'play-feature-graphic-1024x500.png'));
console.log('Native icons and store artwork generated');
