/** Decorative, self-contained artwork for the welcome surface. No user content is interpolated. */
export const WIDGET_PATTERNS = [
  'paper-sculpture', 'architectural-forms', 'conversation-canvas', 'origami',
  'editorial-collage', 'ink-and-grain', 'digital-mosaic', 'kinetic-ribbons',
  'constellation', 'signature-emblem',
] as const;

export type WidgetPattern = typeof WIDGET_PATTERNS[number];

const artwork: Record<WidgetPattern, string> = {
  'paper-sculpture': `
    <g class="art-shadow"><path class="art-deep" d="M182-34h250v238c-54-25-107-11-146 18-49 36-87 32-120-9 52-26 72-69 41-104-17-20-28-43-25-133Z"/>
    <path class="art-mid" d="M241-32h187v200c-48-15-78-2-112 21-42 27-87 19-121-10 63-19 90-72 63-119-15-24-21-50-17-92Z"/>
    <path class="art-face" d="M293-32h142v149c-39-1-65 16-95 36-48 29-98 22-131-9 69-16 105-67 84-112-9-20-11-40 0-64Z"/>
    <path class="art-highlight" d="M319-22c-15 58 18 91-12 132-16 20-43 32-73 38"/></g>
    <path class="art-hairline" d="M167 215c42 27 93 31 139 2 39-25 71-41 121-29M190 188c45 26 88 27 128-1 34-24 64-36 110-22"/>`,
  'architectural-forms': `
    <g class="art-shadow"><path class="art-deep" d="M248-20h193v270H248z"/><path class="art-face" fill-rule="evenodd" d="M268-28h144v264H268V95a72 72 0 0 1 144 0h-36a36 36 0 0 0-72 0v141h-36Z"/>
    <path class="art-mid" d="M183 245V95a93 93 0 0 1 93-93h18v38h-18a55 55 0 0 0-55 55v150Z"/>
    <path class="art-soft" d="M316 237V98a31 31 0 0 1 62 0v139Z"/>
    <path class="art-deep" d="M192 252h220v13H192z"/></g>
    <path class="art-hairline" d="M175 253V96A101 101 0 0 1 276-5M226 236V94a49 49 0 0 1 49-49"/>
    <path class="art-hairline" d="M255 254V88a82 82 0 0 1 164 0v166"/>`,
  'conversation-canvas': `
    <path class="art-hairline" d="M171 64c59-12 86 8 95 46m36 18c46 10 70 35 84 77M202 174c33-20 62-20 84-9"/>
    <g class="art-shadow"><path class="art-mid" d="M229 17h142a34 34 0 0 1 34 34v55a34 34 0 0 1-34 34h-52l-33 30v-30h-57a34 34 0 0 1-34-34V51a34 34 0 0 1 34-34Z"/>
    <path class="art-face" d="M252 30h117a24 24 0 0 1 24 24v48a24 24 0 0 1-24 24h-62l-19 21v-21h-36a24 24 0 0 1-24-24V54a24 24 0 0 1 24-24Z"/>
    <path class="art-soft" d="M220 164h103a29 29 0 0 1 29 29v29a29 29 0 0 1-29 29h-44l-24 20v-20h-35a29 29 0 0 1-29-29v-29a29 29 0 0 1 29-29Z"/></g>
    <path class="art-ink" d="M257 73h104M257 90h72M218 202h94M218 218h60"/>
    <circle class="art-dot" cx="187" cy="64" r="5"/><circle class="art-dot" cx="379" cy="175" r="4"/>`,
  'origami': `
    <g class="art-shadow"><path class="art-deep" d="m224 238 82-162 112-47-37 180-157 29Z"/>
    <path class="art-face" d="m205 222 94-168 118-28-76 117-136 79Z"/>
    <path class="art-mid" d="m299 54 42 89 76-117Z"/>
    <path class="art-soft" d="m205 222 136-79 40 66Z"/>
    <path class="art-highlight-fill" d="m205 222 94-168-13 119Z"/>
    <path class="art-deep" d="m341 143 76-117-36 183Z"/></g>
    <path class="art-hairline" d="m299 54 42 89-136 79m136-79 40 66M205 222l81-49 13-119"/>
    <path class="art-hairline" d="m178 246 25-15m185-209 26-8"/>`,
  'editorial-collage': `
    <g transform="rotate(-11 322 118)" class="art-shadow"><rect class="art-mid" x="220" y="-16" width="160" height="224" rx="3"/><rect class="art-face" x="238" y="-7" width="168" height="211" rx="3"/></g>
    <path class="art-deep" d="M327-10h100v112c-25-9-48-7-67 5-23 14-44 13-64-3 30-20 48-54 31-114Z"/>
    <path class="art-soft" d="M183 190c37-44 66-34 97-57 27-20 62-18 78 7 19 29 4 64-32 70-39 7-67 28-107 35-31 5-53-20-36-55Z"/>
    <path class="art-hairline" d="M205 203c52-45 71-22 111-62m-101 89c42-9 72-31 112-38M263 11h102M263 22h76M263 33h91"/>
    <path class="art-ink" d="M263 62h66M263 72h91M263 82h81"/>
    <circle class="art-dot" cx="370" cy="150" r="10"/>`,
  'ink-and-grain': `
    <defs><filter id="ink-diffusion" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter><filter id="ink-grain"><feTurbulence type="fractalNoise" baseFrequency=".62" numOctaves="3" seed="8" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><mask id="ink-mask"><rect width="420" height="300" fill="white"/><rect width="420" height="300" filter="url(#ink-grain)" opacity=".28"/></mask></defs>
    <g mask="url(#ink-mask)"><path class="art-soft" filter="url(#ink-diffusion)" d="M297-25c62-14 117 19 123 84 6 55-38 83-39 131-2 49-49 71-100 49-49-21-89-50-91-101-3-56 43-55 53-95 10-36 21-59 54-68Z"/>
    <path class="art-mid" d="M320-20c56 9 83 53 73 103-10 47-50 53-56 99-6 37-49 48-84 26-37-22-60-53-45-91 12-30 47-34 54-73 8-43 26-69 58-64Z"/>
    <path class="art-deep" d="M348-4c29 15 38 45 31 78-9 41-49 63-51 89-11-37-61-47-60-82 1-35 31-38 37-68 6-23 24-27 43-17Z"/></g>
    <path class="art-hairline" d="M193 206c49 38 78 46 122 35m-106-48c-7-17-6-34 0-49"/>
    <circle class="art-dot" cx="203" cy="113" r="3"/><circle class="art-dot" cx="190" cy="155" r="2"/><circle class="art-dot" cx="399" cy="202" r="4"/>`,
  'digital-mosaic': `
    <g class="art-shadow"><path class="art-face" d="M268-5h74v74h-74z"/><path class="art-mid" d="M350-5h75v74h-75z"/><path class="art-soft" d="M188 77h72v73h-72z"/><path class="art-deep" d="M268 77h74v73h-74z"/><path class="art-face" d="M350 77h75v73h-75z"/><path class="art-mid" d="M222 158h120v65H222z"/><path class="art-soft" d="M350 158h75v65h-75z"/></g>
    <path class="art-highlight-fill" d="M281 9h48v47h-48zM363 90h49v47h-49z"/>
    <path class="art-ink" d="M197 90h54m-54 12h36m46 75h51m-51 13h32M362 176h50m-50 12h35"/>
    <path class="art-hairline" d="M187 235h236m-156 9h158"/><circle class="art-dot" cx="388" cy="33" r="13"/>`,
  'kinetic-ribbons': `
    <g class="art-shadow"><path class="art-deep" d="M192 25c102-76 214-31 216 51 1 63-50 88-103 103-48 14-68 33-53 84l-37-19c-23-68 12-104 80-124 49-14 68-29 64-55-8-49-89-52-167-11Z"/>
    <path class="art-face" d="M192 21c99-68 192-42 201 29 8 56-37 81-98 99-52 16-80 45-49 103l-48-19c-21-71 22-108 84-126 44-12 67-24 62-52-8-36-63-52-152-7Z"/>
    <path class="art-mid" d="M191 47c64-42 127-44 149-19-33-6-79 8-121 34Z"/>
    <path class="art-soft" d="M198 233c-21-71 22-108 84-126l13 42c-52 16-80 45-49 103Z"/></g>
    <path class="art-highlight" d="M207 27c86-52 157-35 170 14m-163 171c-7-44 16-70 78-90"/>`,
  'constellation': `
    <path class="art-hairline" d="m179 174 56-99 78 30 53-86 41 83-57 72-80-11-52 74m17-162 35 88m43-58 37 69m-80-11 43-58M179 174l91-11m96-144-53 86"/>
    <path class="art-hairline" d="M213 27c70-42 143-35 189 4M194 210c55 54 129 59 196 17"/>
    <g class="art-shadow"><circle class="art-mid" cx="235" cy="75" r="12"/><circle class="art-face" cx="313" cy="105" r="9"/><circle class="art-mid" cx="366" cy="19" r="8"/><circle class="art-face" cx="350" cy="174" r="13"/><circle class="art-soft" cx="270" cy="163" r="11"/></g>
    <circle class="art-dot" cx="179" cy="174" r="6"/><circle class="art-dot" cx="407" cy="102" r="5"/><circle class="art-dot" cx="218" cy="237" r="4"/>
    <path class="art-ink" d="M307 86v38m-19-19h38m19 53v32m-16-16h32"/>`,
  'signature-emblem': `
    <g class="art-shadow" transform="rotate(-11 321 133)">
      <path class="art-deep" d="m214 46 106-41 101 52 10 113-105 78-112-41-44-86Z"/>
      <path class="art-mid" d="m224 39 98-28 91 50 10 102-97 70-104-40-40-75Z"/>
      <path class="art-face" d="m239 49 82-21 76 45 8 81-81 61-88-38-33-61Z"/>
      <path class="art-soft" d="m260 62 62-16 59 36 5 64-63 48-69-30-26-52Z"/>
      <path class="art-highlight" d="m238 52 83-24 75 45M211 119l29 58 86 38"/>
    </g>
    <path class="art-hairline" d="m181 233 53 15 91 13 70-38M175 83l39-44 107-36"/>
    <path class="art-soft" d="m387 11 8-11 8 11-8 11Z"/>`,
};

export function renderWidgetPattern(pattern: WidgetPattern): string {
  return `<div class="widget-pattern-art" aria-hidden="true"><svg viewBox="0 0 420 300" preserveAspectRatio="xMaxYMin meet" xmlns="http://www.w3.org/2000/svg">
    ${artwork[pattern]}
  </svg></div>`;
}
