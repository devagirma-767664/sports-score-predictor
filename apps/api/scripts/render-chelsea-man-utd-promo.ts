import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';

const width = 1200;
const height = 630;
const root = process.cwd();

const paths = {
  background: resolve(root, 'docs/promotion-banners/chelsea-vs-man-utd-background.png'),
  chelsea: resolve(root, 'docs/promotion-banners/assets/chelsea-logo.png'),
  manchesterUnited: resolve(root, 'docs/promotion-banners/assets/manchester-united-logo.png'),
  allSport: resolve(root, 'apps/client/public/assets/all-sport-logo.webp'),
  ethiopicFont: resolve(root, 'apps/client/public/assets/noto-sans-ethiopic-bold.ttf'),
  latinFont: resolve(root, 'apps/client/public/assets/noto-sans-bold.ttf'),
  output: resolve(root, 'docs/promotion-banners/chelsea-vs-manchester-united-facebook-am-v2.png'),
};

const [ethiopicFont, latinFont] = await Promise.all([
  readFile(paths.ethiopicFont),
  readFile(paths.latinFont),
]);

const fontStyle = `
  @font-face {
    font-family: 'Promo Ethiopic';
    src: url(data:font/truetype;base64,${ethiopicFont.toString('base64')}) format('truetype');
  }
  @font-face {
    font-family: 'Promo Latin';
    src: url(data:font/truetype;base64,${latinFont.toString('base64')}) format('truetype');
  }
  text {
    font-family: 'Promo Ethiopic', 'Promo Latin', sans-serif;
    font-weight: 700;
    paint-order: stroke fill;
    stroke: #031226;
    stroke-width: 3px;
    stroke-linejoin: round;
  }
  .clean-text {
    paint-order: normal;
    stroke: none;
  }
`;

const overlay = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="topShade" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="#020712" stop-opacity="0.88"/>
      <stop offset="1" stop-color="#020712" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="infoPanel" x1="0" y1="0" x2="1" y2="0">
      <stop stop-color="#061936" stop-opacity="0.92"/>
      <stop offset="0.5" stop-color="#0B2349" stop-opacity="0.96"/>
      <stop offset="1" stop-color="#061936" stop-opacity="0.92"/>
    </linearGradient>
    <linearGradient id="notice" x1="0" y1="0" x2="1" y2="0">
      <stop stop-color="#F4A900"/>
      <stop offset="0.5" stop-color="#FFD95B"/>
      <stop offset="1" stop-color="#F4A900"/>
    </linearGradient>
    <style>${fontStyle}</style>
  </defs>

  <rect width="1200" height="155" fill="url(#topShade)"/>
  <rect x="15" y="15" width="212" height="70" rx="18" fill="#031126" fill-opacity="0.78" stroke="#48C6FF" stroke-width="2" stroke-opacity="0.62"/>
  <rect x="282" y="18" width="636" height="105" rx="25" fill="#031126" fill-opacity="0.56" stroke="#F8C646" stroke-width="2"/>
  <rect x="928" y="14" width="257" height="82" rx="18" fill="#26070D" fill-opacity="0.86" stroke="#FF8378" stroke-width="2"/>
  <text x="1057" y="41" text-anchor="middle" font-size="16" fill="#FFD95B" class="clean-text">ይህን ገጽ</text>
  <text x="1057" y="64" text-anchor="middle" font-size="17" fill="#FFFFFF" class="clean-text">ላይክ • ሼር</text>
  <text x="1057" y="87" text-anchor="middle" font-size="16" fill="#FFFFFF" class="clean-text">እና ፎሎው ያድርጉ</text>
  <text x="600" y="65" text-anchor="middle" font-size="46" fill="#FFFFFF">ይገምቱ፤ ይሸለሙ!</text>
  <text x="600" y="103" text-anchor="middle" font-size="23" fill="#FFD95B">የእንግሊዝ ፕሪሚየር ሊግ</text>

  <text x="600" y="216" text-anchor="middle" font-size="18" fill="#FFFFFF" stroke="#4C2900" stroke-width="2">ለ3 ቀዳሚ ትክክለኛ ገማቾች</text>
  <text x="600" y="271" text-anchor="middle" font-size="54" fill="#FFF4B0" stroke="#6E3C00" stroke-width="4">200 ብር</text>
  <text x="600" y="303" text-anchor="middle" font-size="19" fill="#FFFFFF" stroke="#4C2900" stroke-width="2">እያንዳንዳቸው</text>

  <circle cx="600" cy="397" r="42" fill="#07152E" fill-opacity="0.94" stroke="#F8C646" stroke-width="4"/>
  <text x="600" y="412" text-anchor="middle" font-size="42" fill="#FFD95B">ከ</text>

  <rect x="96" y="456" width="270" height="46" rx="18" fill="#051A3C" fill-opacity="0.94" stroke="#6BC5FF" stroke-width="2"/>
  <rect x="834" y="456" width="270" height="46" rx="18" fill="#3B070B" fill-opacity="0.94" stroke="#FF8A83" stroke-width="2"/>
  <text x="231" y="488" text-anchor="middle" font-size="27" fill="#FFFFFF">ቼልሲ</text>
  <text x="969" y="485" text-anchor="middle" font-size="20" fill="#FFFFFF">ማንቸስተር ዩናይትድ</text>

  <rect x="372" y="461" width="456" height="82" rx="24" fill="url(#infoPanel)" stroke="#F8C646" stroke-width="2"/>
  <text x="600" y="495" text-anchor="middle" font-size="24" fill="#FFFFFF">ስታምፎርድ ብሪጅ</text>
  <text x="600" y="524" text-anchor="middle" font-size="17" fill="#DCEBFF">ቅዳሜ ጥቅምት 21 ቀን 2019 ዓ.ም. • ከቀኑ 9:30</text>

  <rect x="22" y="551" width="1156" height="72" rx="18" fill="url(#notice)" stroke="#FFF3B0" stroke-width="2"/>
  <text x="600" y="579" text-anchor="middle" font-size="21" fill="#07152E" class="clean-text">ግምትዎን በ allsport.com.et ድረ ገጽ ብቻ ያስገቡ</text>
  <text x="600" y="607" text-anchor="middle" font-size="17" fill="#07152E" class="clean-text">በ allsport.com.et የተሳተፉ ገማቾች ብቻ ለሽልማት ይታሰባሉ!</text>
</svg>`);

const [background, chelsea, manchesterUnited, allSport] = await Promise.all([
  sharp(paths.background).resize(width, height, { fit: 'fill' }).png().toBuffer(),
  sharp(paths.chelsea).resize(218, 218, { fit: 'contain' }).png().toBuffer(),
  sharp(paths.manchesterUnited).resize(218, 218, { fit: 'contain' }).png().toBuffer(),
  sharp(paths.allSport).resize(178, 59, { fit: 'contain' }).png().toBuffer(),
]);

const output = await sharp(background)
  .composite([
    { input: overlay, left: 0, top: 0 },
    { input: allSport, left: 27, top: 22 },
    { input: chelsea, left: 127, top: 236 },
    { input: manchesterUnited, left: 855, top: 236 },
  ])
  .png({ compressionLevel: 9, adaptiveFiltering: true })
  .toBuffer();

await writeFile(paths.output, output);
console.log(paths.output);
