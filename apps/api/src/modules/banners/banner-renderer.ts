import { readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import type {
  BannerRenderSpec,
  BannerSponsorBrand,
  GamePromoBannerSpec,
  WinnerAnnouncementBannerSpec,
} from './banner-spec.js';
import type {
  BannerRenderAssets,
  BannerRendererPort,
  BannerSponsorLogoAsset,
  BannerTeamCrestAssets,
} from './banner-worker.types.js';

export class BannerRenderingError extends Error {
  constructor(public readonly safeMessage: string) {
    super(safeMessage);
    this.name = 'BannerRenderingError';
  }
}

interface SponsorLogoLayoutItem {
  sponsor: BannerSponsorBrand;
  left: number;
  top: number;
  width: number;
  height: number;
}

export class SharpBannerRenderer implements BannerRendererPort {
  constructor(
    private readonly fontFilePath: string = getBundledBannerFontFile(),
    private readonly platformLogoFilePath: string = getBundledPlatformLogoFile(),
    private readonly latinFontFilePath: string = getBundledBannerLatinFontFile(),
  ) {}

  async render(spec: BannerRenderSpec, assets: BannerRenderAssets = { sponsorLogos: [] }): Promise<Buffer> {
    let font: Buffer;
    let latinFont: Buffer;
    let platformLogo: Buffer;
    try {
      [font, latinFont, platformLogo] = await Promise.all([
        readFile(this.fontFilePath),
        readFile(this.latinFontFilePath),
        readFile(this.platformLogoFilePath),
      ]);
    } catch {
      throw new BannerRenderingError('The configured banner brand assets could not be read.');
    }
    if (font.length < 1_000 || font.length > 10 * 1_024 * 1_024) {
      throw new BannerRenderingError('The configured Ethiopic font file is invalid.');
    }
    if (latinFont.length < 1_000 || latinFont.length > 10 * 1_024 * 1_024) {
      throw new BannerRenderingError('The configured Latin font file is invalid.');
    }

    const layout = createSponsorLogoLayout(spec);
    const assetsBySponsorId = new Map(assets.sponsorLogos.map((asset) => [asset.sponsorId, asset.body]));
    if (layout.some((item) => !assetsBySponsorId.has(item.sponsor.sponsorId))) {
      throw new BannerRenderingError('A sponsor logo required by the banner could not be loaded.');
    }

    const fontFormat = getFontFormat(this.fontFilePath);
    const latinFontFormat = getFontFormat(this.latinFontFilePath);
    const svg = spec.type === 'game_promo'
      ? renderGamePromoSvg(spec, font, fontFormat, latinFont, latinFontFormat, layout)
      : renderWinnerSvg(spec, font, fontFormat, latinFont, latinFontFormat, layout, assets.teamCrests);

    try {
      const brandWidth = spec.type === 'game_promo' ? 230 : 255;
      const brandHeight = spec.type === 'game_promo' ? 76 : 84;
      const brand = await sharp(platformLogo, { failOn: 'warning', limitInputPixels: 20_000_000 })
        .resize({ width: brandWidth, height: brandHeight, fit: 'inside', withoutEnlargement: true })
        .png()
        .toBuffer();
      const sponsorInset = spec.type === 'winner_announcement' ? 2 : 10;
      const sponsorComposites = await Promise.all(layout.map(async (item) => ({
        input: await sharp(assetsBySponsorId.get(item.sponsor.sponsorId)!, {
          failOn: 'warning',
          limitInputPixels: 20_000_000,
        })
          .resize({
            width: Math.max(1, item.width - sponsorInset * 2),
            height: Math.max(1, item.height - sponsorInset * 2),
            fit: 'contain',
            background: { r: 0, g: 0, b: 0, alpha: 0 },
            withoutEnlargement: true,
          })
          .png()
          .toBuffer(),
        left: item.left + sponsorInset,
        top: item.top + sponsorInset,
        blend: 'over' as const,
      })));
      const titleSponsor = spec.type === 'winner_announcement' ? spec.payload.titleSponsor : null;
      const titleSponsorComposite = titleSponsor ? {
        input: await sharp(assetsBySponsorId.get(titleSponsor.sponsorId)!, {
          failOn: 'warning',
          limitInputPixels: 20_000_000,
        })
          .resize({
            width: 245,
            height: 68,
            fit: 'contain',
            background: { r: 0, g: 0, b: 0, alpha: 0 },
            withoutEnlargement: true,
          })
          .png()
          .toBuffer(),
        left: 755,
        top: 78,
        blend: 'over' as const,
      } : null;
      const crestComposites = spec.type === 'winner_announcement'
        ? await createTeamCrestComposites(assets.teamCrests)
        : [];
      const winnerNameComposites = spec.type === 'winner_announcement'
        ? await createWinnerNameComposites(spec, font, fontFormat, latinFont, latinFontFormat)
        : [];
      const composites = [
        {
          input: brand,
          left: spec.type === 'game_promo' ? 1300 : 44,
          top: spec.type === 'game_promo' ? 24 : 34,
          blend: 'over' as const,
        },
        ...(titleSponsorComposite ? [titleSponsorComposite] : []),
        ...crestComposites,
        ...winnerNameComposites,
        ...sponsorComposites,
      ];

      return await sharp(Buffer.from(svg), { density: 144 })
        .resize(spec.width, spec.height, { fit: 'fill' })
        .composite(composites)
        .png({ compressionLevel: 9, adaptiveFiltering: true })
        .toBuffer();
    } catch (error) {
      if (error instanceof BannerRenderingError) throw error;
      throw new BannerRenderingError('The banner could not be rendered as a PNG.');
    }
  }
}

async function createTeamCrestComposites(
  teamCrests: BannerTeamCrestAssets | undefined,
): Promise<Array<{ input: Buffer; left: number; top: number; blend: 'over' }>> {
  if (!teamCrests) return [];
  const placements: ReadonlyArray<readonly [Buffer | null, number]> = [
    [teamCrests.home, 210],
    [teamCrests.away, 730],
  ];
  const composites = await Promise.all(placements.map(async ([crest, left]) => {
    if (!crest) return null;
    try {
      return {
        input: await sharp(crest, { failOn: 'warning', limitInputPixels: 20_000_000 })
          .resize({
            width: 140,
            height: 140,
            fit: 'contain',
            background: { r: 0, g: 0, b: 0, alpha: 0 },
            withoutEnlargement: true,
          })
          .png()
          .toBuffer(),
        left,
        top: 389,
        blend: 'over' as const,
      };
    } catch {
      // The worker has already accepted the asset. A malformed legacy crest
      // should use the SVG initials badge rather than failing the banner.
      return null;
    }
  }));
  return composites.filter((composite): composite is NonNullable<typeof composite> => composite !== null);
}

async function createWinnerNameComposites(
  spec: WinnerAnnouncementBannerSpec,
  font: Buffer,
  fontFormat: string,
  latinFont: Buffer,
  latinFontFormat: string,
): Promise<Array<{ input: Buffer; left: number; top: number; blend: 'over' }>> {
  const rowHeight = spec.payload.winners.length === 1 ? 90 : spec.payload.winners.length <= 3 ? 68 : 52;
  const rowGap = 7;
  const rowTop = 704;
  const fontData = font.toString('base64');
  const latinFontData = latinFont.toString('base64');
  const composites = await Promise.all(spec.payload.winners.map(async (winner, index) => {
    const name = escapeXml(shortenWinnerName(winner.winnerName));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="${rowHeight}" viewBox="0 0 700 ${rowHeight}">
      <defs>
        <style>
          @font-face { font-family: 'Banner Ethiopic'; src: url(data:font/${fontFormat};base64,${fontData}) format('${fontFormat}'); }
          @font-face { font-family: 'Banner Latin'; src: url(data:font/${latinFontFormat};base64,${latinFontData}) format('${latinFontFormat}'); }
          text { font-family: 'Banner Ethiopic', 'Banner Latin', 'Noto Sans Ethiopic', 'Noto Sans', sans-serif; }
        </style>
      </defs>
      <text x="350" y="${Math.floor(rowHeight / 2) + 13}" text-anchor="middle" font-size="35" font-weight="800" fill="#FFFFFF">${name}</text>
    </svg>`;
    try {
      return {
        input: await sharp(Buffer.from(svg)).png().toBuffer(),
        left: 228,
        top: rowTop + (index * (rowHeight + rowGap)),
        blend: 'over' as const,
      };
    } catch {
      return null;
    }
  }));
  return composites.filter((composite): composite is NonNullable<typeof composite> => composite !== null);
}

function renderGamePromoSvg(
  spec: GamePromoBannerSpec,
  font: Buffer,
  fontFormat: string,
  latinFont: Buffer,
  latinFontFormat: string,
  sponsorLayout: readonly SponsorLogoLayoutItem[],
): string {
  const p = spec.payload;
  return svgShell(spec, font, fontFormat, latinFont, latinFontFormat, `
    <rect width="1600" height="640" fill="url(#bg)"/>
    <circle cx="1450" cy="40" r="290" fill="#159CFF" opacity="0.16"/>
    <path d="M1030 0 L1600 0 L1600 370 Z" fill="#155EEF" opacity="0.10"/>
    <text x="80" y="72" class="eyebrow">${escapeXml(p.eyebrow)}</text>
    <text x="80" y="142" class="title">${escapeXml(p.title)}</text>
    <text x="80" y="186" class="muted">${escapeXml(p.competitionName)}</text>
    <g transform="translate(80 225)">
      <rect width="1440" height="120" rx="25" fill="#FFFFFF" opacity="0.10"/>
      <text x="62" y="76" class="team">${escapeXml(p.homeTeamName)}</text>
      <circle cx="720" cy="60" r="35" fill="#0B2E68" stroke="#38BDF8" stroke-width="2"/>
      <text x="720" y="70" text-anchor="middle" class="versus">ከ</text>
      <text x="1378" y="76" text-anchor="end" class="team">${escapeXml(p.awayTeamName)}</text>
    </g>
    <text x="80" y="405" class="label">${escapeXml(p.kickoffLabel)}፦ <tspan class="value">${escapeXml(p.kickoffValue)}</tspan></text>
    <text x="80" y="454" class="label">${escapeXml(p.predictionDeadlineLabel)}፦ <tspan class="value">${escapeXml(p.predictionDeadlineValue)}</tspan></text>
    <g transform="translate(1025 375)">
      <rect width="495" height="84" rx="22" fill="#FBBF24"/>
      <text x="247" y="54" text-anchor="middle" class="cta dark">${escapeXml(p.callToAction)}</text>
    </g>
    ${renderSponsorBand(0, 495, 1600, 145, p.sponsorLabel, sponsorLayout)}
  `);
}

function renderWinnerSvg(
  spec: WinnerAnnouncementBannerSpec,
  font: Buffer,
  fontFormat: string,
  latinFont: Buffer,
  latinFontFormat: string,
  sponsorLayout: readonly SponsorLogoLayoutItem[],
  teamCrests: BannerTeamCrestAssets | undefined,
): string {
  const p = spec.payload;
  const hasWinners = p.winners.length > 0;
  const winnerRowHeight = p.winners.length === 1 ? 90 : p.winners.length <= 3 ? 68 : 52;
  const winnerRowsTop = 704;
  const winnerRowGap = 7;
  const winnerPanelY = 638;
  const winnerPanelHeight = hasWinners ? 66 + p.winners.length * (winnerRowHeight + winnerRowGap) : 205;
  const winnerPanelBottom = winnerPanelY + winnerPanelHeight;
  const callToActionY = hasWinners ? Math.min(1068, winnerPanelBottom + 42) : 982;
  const winnerRows = p.winners.map((winner, index) => {
    const top = winnerRowsTop + (index * (winnerRowHeight + winnerRowGap));
    const rankRadius = Math.min(22, Math.floor(winnerRowHeight / 2) - 7);
    const nameY = top + Math.floor(winnerRowHeight / 2) + 13;
    return `
      <g transform="translate(104 ${top})">
        <rect width="872" height="${winnerRowHeight}" rx="${Math.min(22, Math.floor(winnerRowHeight / 2))}" fill="#FFFFFF" fill-opacity="0.095" stroke="#53C7FF" stroke-width="1.5" stroke-opacity="0.45"/>
        <rect width="12" height="${winnerRowHeight}" rx="6" fill="#FBBF24"/>
        <circle cx="53" cy="${Math.floor(winnerRowHeight / 2)}" r="${rankRadius}" fill="#FBBF24"/>
        <text x="53" y="${Math.floor(winnerRowHeight / 2) + 8}" text-anchor="middle" class="winner-rank">${winner.rank}</text>
        <text x="474" y="${nameY}" text-anchor="middle" textLength="700" lengthAdjust="spacingAndGlyphs" class="winner-name">${escapeXml(shortenWinnerName(winner.winnerName))}</text>
      </g>`;
  }).join('');
  const homeInitials = teamMark(p.homeTeamName);
  const awayInitials = teamMark(p.awayTeamName);
  const homeCrestVisible = teamCrests?.home !== null && teamCrests?.home !== undefined;
  const awayCrestVisible = teamCrests?.away !== null && teamCrests?.away !== undefined;
  return svgShell(spec, font, fontFormat, latinFont, latinFontFormat, `
    <rect width="1080" height="1350" fill="url(#bg)"/>
    <rect width="1080" height="1350" fill="url(#stadiumGlow)" opacity="0.58"/>
    <ellipse cx="540" cy="445" rx="700" ry="330" fill="url(#skyGlow)" opacity="0.62"/>
    <path d="M0 274 Q540 155 1080 274 L1080 445 Q540 340 0 445 Z" fill="#020A19" fill-opacity="0.72"/>
    <path d="M0 302 Q540 197 1080 302 L1080 408 Q540 318 0 408 Z" fill="url(#crowdLights)" opacity="0.46"/>
    <path d="M167 574 L913 574 L1144 1172 L-64 1172 Z" fill="url(#pitchSurface)" opacity="0.28"/>
    <path d="M167 574 L913 574 M45 1172 L1035 1172 M540 574 L540 1172" fill="none" stroke="#BDEFFF" stroke-width="2" opacity="0.10"/>
    <path d="M319 574 L214 1172 M761 574 L866 1172" fill="none" stroke="#BDEFFF" stroke-width="2" opacity="0.08"/>
    <ellipse cx="540" cy="866" rx="165" ry="112" fill="none" stroke="#BDEFFF" stroke-width="2" opacity="0.10"/>
    <path d="M0 1160 L1080 1160" stroke="#56D1FF" stroke-width="2" opacity="0.18"/>
    <g opacity="0.46">
      <path d="M40 104 L245 366 L104 218 Z" fill="url(#floodBeam)"/>
      <path d="M1040 104 L835 366 L976 218 Z" fill="url(#floodBeam)"/>
      <g transform="translate(24 82) rotate(-14)">
        <rect width="152" height="58" rx="12" fill="#DDF6FF" fill-opacity="0.13" stroke="#6ED7FF" stroke-width="2"/>
        <circle cx="24" cy="19" r="8" fill="#FFFFFF"/><circle cx="52" cy="19" r="8" fill="#FFFFFF"/>
        <circle cx="80" cy="19" r="8" fill="#FFFFFF"/><circle cx="108" cy="19" r="8" fill="#FFFFFF"/>
        <circle cx="38" cy="42" r="8" fill="#FFFFFF"/><circle cx="66" cy="42" r="8" fill="#FFFFFF"/>
        <circle cx="94" cy="42" r="8" fill="#FFFFFF"/><circle cx="122" cy="42" r="8" fill="#FFFFFF"/>
      </g>
      <g transform="translate(904 82) rotate(14)">
        <rect width="152" height="58" rx="12" fill="#DDF6FF" fill-opacity="0.13" stroke="#6ED7FF" stroke-width="2"/>
        <circle cx="24" cy="19" r="8" fill="#FFFFFF"/><circle cx="52" cy="19" r="8" fill="#FFFFFF"/>
        <circle cx="80" cy="19" r="8" fill="#FFFFFF"/><circle cx="108" cy="19" r="8" fill="#FFFFFF"/>
        <circle cx="38" cy="42" r="8" fill="#FFFFFF"/><circle cx="66" cy="42" r="8" fill="#FFFFFF"/>
        <circle cx="94" cy="42" r="8" fill="#FFFFFF"/><circle cx="122" cy="42" r="8" fill="#FFFFFF"/>
      </g>
    </g>
    <g transform="translate(972 246)" opacity="0.18">
      <circle r="88" fill="url(#ballShade)" stroke="#A8E7FF" stroke-width="4"/>
      <polygon points="0,-30 29,-9 18,26 -18,26 -29,-9" fill="#03132F" stroke="#BDEFFF" stroke-width="3"/>
      <path d="M0 -30 L-11 -70 M29 -9 L66 -27 M18 26 L42 62 M-18 26 L-47 59 M-29 -9 L-66 -31" fill="none" stroke="#05204A" stroke-width="8"/>
      <path d="M-11 -70 Q18 -83 43 -64 M66 -27 Q84 0 75 31 M42 62 Q10 82 -20 72 M-47 59 Q-75 39 -78 9 M-66 -31 Q-49 -60 -11 -70" fill="none" stroke="#BDEFFF" stroke-width="3"/>
    </g>
    <ellipse cx="540" cy="527" rx="620" ry="370" fill="url(#pitchGlow)" opacity="0.32"/>
    <path d="M-40 245 C220 85 860 85 1120 245" fill="none" stroke="#3CC6FF" stroke-width="2" opacity="0.22"/>
    <path d="M-85 272 C220 112 860 112 1165 272" fill="none" stroke="#FBBF24" stroke-width="1" opacity="0.25"/>
    <path d="M0 0 H1080 V196 L0 330 Z" fill="#0A3B87" opacity="0.34"/>
    <path d="M0 0 H1080 V112 L0 244 Z" fill="#155EEF" opacity="0.17"/>
    <circle cx="76" cy="270" r="10" fill="#FBBF24" opacity="0.85"/>
    <circle cx="1006" cy="290" r="8" fill="#44D3FF" opacity="0.86"/>
    <line x1="50" y1="178" x2="1030" y2="178" stroke="#56D1FF" stroke-width="2" opacity="0.52"/>
    ${p.titleSponsor ? `
      <rect x="715" y="28" width="315" height="132" rx="22" fill="#FFFFFF" fill-opacity="0.98" stroke="#FBBF24" stroke-width="3"/>
      <text x="873" y="61" text-anchor="middle" class="title-sponsor-label">${escapeXml(p.titleSponsorLabel)}</text>
    ` : ''}
    <text x="540" y="119" text-anchor="middle" textLength="470" lengthAdjust="spacingAndGlyphs" class="game-title">${escapeXml(p.gameTitle)}</text>
    <text x="540" y="218" text-anchor="middle" class="eyebrow">${escapeXml(p.eyebrow)}</text>
    <text x="540" y="278" text-anchor="middle" class="winner-title">${escapeXml(p.congratulations)}</text>
    <g transform="translate(65 310)">
      <rect width="950" height="288" rx="36" fill="#061B3D" fill-opacity="0.87" stroke="#48C6FF" stroke-width="2" stroke-opacity="0.56"/>
      <rect x="22" y="21" width="906" height="246" rx="26" fill="#FFFFFF" fill-opacity="0.045"/>
      <text x="475" y="52" text-anchor="middle" class="final-score-label">${escapeXml(p.finalScoreLabel)}</text>
      <text x="475" y="154" text-anchor="middle" class="score accent">${escapeXml(p.finalScore)}</text>
      <rect x="430" y="177" width="90" height="30" rx="15" fill="#FBBF24" fill-opacity="0.94"/>
      <text x="475" y="198" text-anchor="middle" class="full-time">FULL TIME</text>
      <g transform="translate(80 79)">
        <circle cx="135" cy="70" r="76" fill="#FFFFFF" fill-opacity="0.12" stroke="#53C7FF" stroke-width="2"/>
        <circle cx="135" cy="70" r="65" fill="#062452" stroke="#FBBF24" stroke-width="2" stroke-opacity="0.65"/>
        ${homeCrestVisible ? '' : `<text x="135" y="85" text-anchor="middle" class="crest-mark">${escapeXml(homeInitials)}</text>`}
        <text x="135" y="176" text-anchor="middle" textLength="255" lengthAdjust="spacingAndGlyphs" class="team-name">${escapeXml(p.homeTeamName)}</text>
      </g>
      <g transform="translate(600 79)">
        <circle cx="135" cy="70" r="76" fill="#FFFFFF" fill-opacity="0.12" stroke="#53C7FF" stroke-width="2"/>
        <circle cx="135" cy="70" r="65" fill="#062452" stroke="#FBBF24" stroke-width="2" stroke-opacity="0.65"/>
        ${awayCrestVisible ? '' : `<text x="135" y="85" text-anchor="middle" class="crest-mark">${escapeXml(awayInitials)}</text>`}
        <text x="135" y="176" text-anchor="middle" textLength="255" lengthAdjust="spacingAndGlyphs" class="team-name">${escapeXml(p.awayTeamName)}</text>
      </g>
    </g>
    <g transform="translate(64 ${winnerPanelY})">
      <rect width="952" height="${winnerPanelHeight}" rx="30" fill="#051933" fill-opacity="0.82" stroke="#55CCFF" stroke-width="1.5" stroke-opacity="0.48"/>
      <rect x="27" y="20" width="898" height="32" rx="16" fill="#FBBF24" fill-opacity="0.14"/>
      <text x="476" y="43" text-anchor="middle" class="winner-label">${escapeXml(p.winnerLabel)}</text>
      ${hasWinners ? '' : `<text x="476" y="127" text-anchor="middle" textLength="800" lengthAdjust="spacingAndGlyphs" class="no-winner-message">${escapeXml(p.noWinnerMessage)}</text>`}
    </g>
    ${winnerRows}
    <g transform="translate(110 ${callToActionY})">
      <rect x="4" y="5" width="852" height="78" rx="27" fill="#020817" fill-opacity="0.48"/>
      <rect width="860" height="78" rx="27" fill="url(#ctaGold)" stroke="#FFF1A6" stroke-width="2"/>
      <circle cx="42" cy="39" r="17" fill="#071B3B" fill-opacity="0.92"/>
      <path d="M35 39 H49 M44 34 L49 39 L44 44" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="818" cy="39" r="17" fill="#071B3B" fill-opacity="0.92"/>
      <path d="M811 39 H825 M820 34 L825 39 L820 44" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="430" y="51" text-anchor="middle" class="next-game-cta dark">${escapeXml(p.callToAction)}</text>
    </g>
    ${renderSponsorBand(0, 1172, 1080, 178, null, sponsorLayout, {
      transparent: true,
      showFrames: false,
    })}
  `);
}

function renderSponsorBand(
  x: number,
  y: number,
  width: number,
  height: number,
  label: string | null,
  layout: readonly SponsorLogoLayoutItem[],
  options: { transparent?: boolean; showFrames?: boolean } = {},
): string {
  if (layout.length === 0) return '';
  const frames = options.showFrames === false ? '' : layout.map((item) => {
    const stroke = item.sponsor.level === 'title'
      ? '#FBBF24'
      : item.sponsor.level === 'gold' ? '#F5D46F' : '#CBD5E1';
    return `<rect x="${item.left}" y="${item.top}" width="${item.width}" height="${item.height}" rx="14" fill="#FFFFFF" fill-opacity="0.96" stroke="${stroke}" stroke-width="3"/>`;
  }).join('');
  const band = options.transparent ? '' : `
    <rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#041329" fill-opacity="0.94"/>
    <line x1="${x}" y1="${y}" x2="${x + width}" y2="${y}" stroke="#38BDF8" stroke-width="2" opacity="0.7"/>`;
  const labelMarkup = label
    ? `<text x="${width / 2}" y="${y + 36}" text-anchor="middle" class="sponsor-label">${escapeXml(label)}</text>`
    : '';
  return `
    ${band}
    ${labelMarkup}
    ${frames}
  `;
}

export function createSponsorLogoLayout(spec: BannerRenderSpec): SponsorLogoLayoutItem[] {
  const sponsors = spec.payload.sponsors;
  if (sponsors.length === 0) return [];

  if (spec.type === 'game_promo') {
    return layoutGrid(sponsors, {
      left: 52,
      top: 540,
      width: 1496,
      height: 82,
      maximumColumns: 10,
      maximumCellWidth: 180,
      maximumCellHeight: 82,
      columnGap: 10,
      rowGap: 7,
    });
  }

  return layoutGrid(sponsors, {
    left: 40,
    top: 1194,
    width: 1000,
    height: 142,
    maximumColumns: 5,
    maximumCellWidth: 260,
    maximumCellHeight: 134,
    columnGap: 16,
    rowGap: 8,
  });
}

function layoutGrid(
  sponsors: readonly BannerSponsorBrand[],
  area: {
    left: number;
    top: number;
    width: number;
    height: number;
    maximumColumns: number;
    maximumCellWidth: number;
    maximumCellHeight: number;
    columnGap: number;
    rowGap: number;
  },
): SponsorLogoLayoutItem[] {
  const columns = Math.min(area.maximumColumns, sponsors.length);
  const rows = Math.ceil(sponsors.length / columns);
  const cellHeight = Math.min(
    area.maximumCellHeight,
    Math.max(24, Math.floor((area.height - area.rowGap * (rows - 1)) / rows)),
  );
  const usedHeight = cellHeight * rows + area.rowGap * (rows - 1);
  const gridTop = area.top + Math.floor((area.height - usedHeight) / 2);
  const results: SponsorLogoLayoutItem[] = [];

  for (let row = 0; row < rows; row += 1) {
    const rowSponsors = sponsors.slice(row * columns, (row + 1) * columns);
    const cellWidth = Math.min(
      area.maximumCellWidth,
      Math.floor((area.width - area.columnGap * (rowSponsors.length - 1)) / rowSponsors.length),
    );
    const usedWidth = cellWidth * rowSponsors.length + area.columnGap * (rowSponsors.length - 1);
    const rowLeft = area.left + Math.floor((area.width - usedWidth) / 2);
    rowSponsors.forEach((sponsor, column) => {
      results.push({
        sponsor,
        left: rowLeft + column * (cellWidth + area.columnGap),
        top: gridTop + row * (cellHeight + area.rowGap),
        width: cellWidth,
        height: cellHeight,
      });
    });
  }
  return results;
}

function svgShell(
  spec: BannerRenderSpec,
  font: Buffer,
  fontFormat: string,
  latinFont: Buffer,
  latinFontFormat: string,
  body: string,
): string {
  const fontData = font.toString('base64');
  const latinFontData = latinFont.toString('base64');
  return `<?xml version="1.0" encoding="UTF-8"?>
  <svg xmlns="http://www.w3.org/2000/svg" width="${spec.width}" height="${spec.height}" viewBox="0 0 ${spec.width} ${spec.height}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#020817"/><stop offset="0.55" stop-color="#081D41"/><stop offset="1" stop-color="#0B3270"/></linearGradient>
      <radialGradient id="stadiumGlow" cx="50%" cy="28%" r="72%"><stop offset="0" stop-color="#1267C6"/><stop offset="0.5" stop-color="#07336D" stop-opacity="0.5"/><stop offset="1" stop-color="#010714" stop-opacity="0"/></radialGradient>
      <radialGradient id="skyGlow" cx="50%" cy="45%" r="56%"><stop offset="0" stop-color="#56D8FF" stop-opacity="0.32"/><stop offset="0.55" stop-color="#1267C6" stop-opacity="0.16"/><stop offset="1" stop-color="#031025" stop-opacity="0"/></radialGradient>
      <radialGradient id="pitchGlow" cx="50%" cy="42%" r="63%"><stop offset="0" stop-color="#19B6FF" stop-opacity="0.22"/><stop offset="0.68" stop-color="#0A4E91" stop-opacity="0.09"/><stop offset="1" stop-color="#020817" stop-opacity="0"/></radialGradient>
      <linearGradient id="pitchSurface" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#167B86" stop-opacity="0.18"/><stop offset="1" stop-color="#035542" stop-opacity="0.76"/></linearGradient>
      <linearGradient id="floodBeam" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#E8FAFF" stop-opacity="0.28"/><stop offset="1" stop-color="#3CC6FF" stop-opacity="0"/></linearGradient>
      <linearGradient id="ctaGold" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#F3A712"/><stop offset="0.5" stop-color="#FFD44D"/><stop offset="1" stop-color="#F3A712"/></linearGradient>
      <radialGradient id="ballShade" cx="35%" cy="28%" r="78%"><stop stop-color="#FFFFFF"/><stop offset="0.58" stop-color="#BDEFFF"/><stop offset="1" stop-color="#4A83BC"/></radialGradient>
      <pattern id="crowdLights" width="26" height="18" patternUnits="userSpaceOnUse">
        <circle cx="5" cy="5" r="2.2" fill="#70D9FF"/><circle cx="18" cy="11" r="1.8" fill="#FBBF24"/>
      </pattern>
      <style>
        @font-face { font-family: 'Banner Ethiopic'; src: url(data:font/${fontFormat};base64,${fontData}) format('${fontFormat}'); }
        @font-face { font-family: 'Banner Latin'; src: url(data:font/${latinFontFormat};base64,${latinFontData}) format('${latinFontFormat}'); }
        text { font-family: 'Banner Ethiopic', 'Banner Latin', 'Noto Sans Ethiopic', 'Noto Sans', sans-serif; fill: #FFFFFF; }
        .eyebrow { font-size: 32px; font-weight: 700; fill: #FBBF24; }
        .title { font-size: 56px; font-weight: 700; }
        .winner-label { font-size: 24px; font-weight: 700; fill: #C9D8ED; }
        .winner-title { font-size: 50px; font-weight: 700; fill: #FFFFFF; }
        .winner-rank { font-size: 21px; font-weight: 800; fill: #0B2E68; }
        .winner-name { font-family: 'Banner Ethiopic', 'Banner Latin', 'Noto Sans Ethiopic', 'Noto Sans', sans-serif; font-size: 35px; font-weight: 800; fill: #FFFFFF; }
        .no-winner-message { font-size: 34px; font-weight: 700; fill: #FFFFFF; }
        .title-sponsor-label { font-size: 18px; font-weight: 700; fill: #0B3270; }
        .game-title { font-size: 25px; font-weight: 700; fill: #D5E9FF; }
        .final-score-label { font-size: 27px; font-weight: 700; fill: #BDE8FF; }
        .full-time { font-size: 15px; font-family: 'Banner Latin', 'Noto Sans', sans-serif; font-weight: 800; fill: #07152E; letter-spacing: 1px; }
        .team-name { font-size: 27px; font-weight: 700; fill: #FFFFFF; }
        .crest-mark { font-size: 40px; font-weight: 800; fill: #FBBF24; }
        .team { font-size: 41px; font-weight: 700; }
        .team.small { font-size: 36px; }
        .versus { font-size: 26px; font-weight: 700; fill: #FBBF24; }
        .muted { font-size: 27px; fill: #C9D8ED; }
        .label { font-size: 25px; fill: #C9D8ED; }
        .value { fill: #FFFFFF; font-weight: 700; }
        .score { font-size: 72px; font-weight: 700; }
        .accent, .prize { fill: #FBBF24; }
        .prize { font-size: 46px; font-weight: 700; }
        .motivation { font-size: 28px; font-weight: 700; fill: #EAF4FF; }
        .cta { font-size: 27px; font-weight: 700; }
        .next-game-cta { font-size: 30px; font-weight: 700; }
        .dark { fill: #07152E; }
        .sponsor-label { font-size: 24px; font-weight: 700; fill: #EAF4FF; }
      </style>
    </defs>
    ${body}
  </svg>`;
}

function teamMark(name: string): string {
  return Array.from(name.trim()).slice(0, 2).join('').toUpperCase() || 'FC';
}

function shortenWinnerName(name: string): string {
  const characters = Array.from(name.trim());
  return characters.length > 32 ? `${characters.slice(0, 29).join('')}...` : name;
}

export function getBundledBannerFontFile(): string {
  return join(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    '..',
    '..',
    'client',
    'public',
    'assets',
    'noto-sans-ethiopic-bold.ttf',
  );
}

export function getBundledBannerLatinFontFile(): string {
  return join(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    '..',
    '..',
    'client',
    'public',
    'assets',
    'noto-sans-bold.ttf',
  );
}

export function getBundledPlatformLogoFile(): string {
  return join(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    '..',
    '..',
    'client',
    'public',
    'assets',
    'all-sport-logo.webp',
  );
}

function getFontFormat(path: string): 'woff' | 'woff2' | 'truetype' {
  const extension = extname(path).toLowerCase();
  if (extension === '.woff') return 'woff';
  if (extension === '.woff2') return 'woff2';
  return 'truetype';
}

function escapeXml(value: string | null | undefined): string {
  return (value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}
