import JSZip from 'jszip';

export interface AssetItem {
  id: string;
  folder: 'logos' | 'profile-icons' | 'ui-components';
  filename: string;
  title: string;
  description: string;
  svg: string;
}

export const ESSENTIAL_ASSETS: AssetItem[] = [
  {
    id: 'logo-primary',
    folder: 'logos',
    filename: 'udsm-presence-logo-primary.svg',
    title: 'Primary Shield Wordmark',
    description: 'Official Blue, Black & Orange UDSM Presence brand lockup for headers and portals.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 72" fill="none">
  <rect width="320" height="72" rx="12" fill="#0A0F1A"/>
  <path d="M24 16L44 22V38C44 48.5 35.5 55.8 24 59C12.5 55.8 4 48.5 4 38V22L24 16Z" transform="translate(14 0)" fill="#0056D2"/>
  <circle cx="38" cy="36" r="8" fill="#FFFFFF"/>
  <circle cx="38" cy="36" r="4" fill="#EA580C"/>
  <text x="72" y="34" fill="#FFFFFF" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="20" font-weight="700">UDSM Presence</text>
  <text x="72" y="52" fill="#94A3B8" font-family="DM Sans, Arial, sans-serif" font-size="11" font-weight="500">CoICT Academic Verification</text>
</svg>`,
  },
  {
    id: 'logo-monochrome',
    folder: 'logos',
    filename: 'udsm-presence-logo-light.svg',
    title: 'Light Surface Logo',
    description: 'High-contrast lockup tailored for white cards, printed reports, and PDF exports.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 72" fill="none">
  <rect x="1" y="1" width="318" height="70" rx="11" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
  <path d="M24 16L44 22V38C44 48.5 35.5 55.8 24 59C12.5 55.8 4 48.5 4 38V22L24 16Z" transform="translate(14 0)" fill="#0A0F1A"/>
  <path d="M38 26V46M28 36H48" stroke="#EA580C" stroke-width="3.5" stroke-linecap="round"/>
  <text x="72" y="34" fill="#0A0F1A" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="20" font-weight="700">UDSM Presence</text>
  <text x="72" y="52" fill="#475569" font-family="DM Sans, Arial, sans-serif" font-size="11" font-weight="500">Facial + Wi-Fi Authentication</text>
</svg>`,
  },
  {
    id: 'logo-icon-square',
    folder: 'logos',
    filename: 'udsm-presence-app-icon.svg',
    title: 'App Launcher Icon',
    description: 'Square 1:1 emblem for mobile shortcuts, favicons, and SSO screens.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">
  <rect width="96" height="96" rx="20" fill="#0056D2"/>
  <path d="M48 16L74 25V47C74 63.5 62.5 74.8 48 80C33.5 74.8 22 63.5 22 47V25L48 16Z" fill="#0A0F1A"/>
  <path d="M36 46C36 39.4 41.4 34 48 34C54.6 34 60 39.4 60 46" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>
  <circle cx="48" cy="52" r="7" fill="#EA580C"/>
</svg>`,
  },
  {
    id: 'avatar-student',
    folder: 'profile-icons',
    filename: 'role-student-avatar.svg',
    title: 'Student Profile Icon',
    description: 'Cobalt blue avatar emblem representing enrolled undergraduate and postgraduate students.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">
  <rect width="96" height="96" rx="48" fill="#EFF6FF"/>
  <circle cx="48" cy="48" r="46" stroke="#0056D2" stroke-width="4"/>
  <circle cx="48" cy="37" r="14" fill="#0056D2"/>
  <path d="M24 76C26.5 61 36.2 54 48 54C59.8 54 69.5 61 72 76" fill="#0A0F1A"/>
  <path d="M32 24L48 17L64 24L48 31L32 24Z" fill="#EA580C"/>
</svg>`,
  },
  {
    id: 'avatar-lecturer',
    folder: 'profile-icons',
    filename: 'role-lecturer-avatar.svg',
    title: 'Lecturer / Staff Icon',
    description: 'Black and blue academic staff badge for session moderators and course instructors.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">
  <rect width="96" height="96" rx="48" fill="#0A0F1A"/>
  <circle cx="48" cy="36" r="14" fill="#FFFFFF"/>
  <path d="M24 76C27 61 36.5 54 48 54C59.5 54 69 61 72 76" fill="#0056D2"/>
  <rect x="38" y="56" width="20" height="5" rx="2.5" fill="#EA580C"/>
</svg>`,
  },
  {
    id: 'avatar-super-admin',
    folder: 'profile-icons',
    filename: 'role-super-admin-avatar.svg',
    title: 'Super Admin Icon',
    description: 'High-authority orange & obsidian shield avatar assigned to system administrators.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">
  <rect width="96" height="96" rx="48" fill="#0A0F1A"/>
  <circle cx="48" cy="48" r="44" stroke="#EA580C" stroke-width="4"/>
  <path d="M48 22L68 30V48C68 60.5 59.5 69.5 48 74C36.5 69.5 28 60.5 28 48V30L48 22Z" fill="#0056D2"/>
  <path d="M48 35L51.8 43.2L60.8 44.3L54.1 50.4L55.9 59.2L48 54.8L40.1 59.2L41.9 50.4L35.2 44.3L44.2 43.2L48 35Z" fill="#EA580C"/>
</svg>`,
  },
  {
    id: 'avatar-registrar',
    folder: 'profile-icons',
    filename: 'role-registrar-avatar.svg',
    title: 'Registrar / QA Icon',
    description: 'Institutional verification avatar for official CSV registry and examination audits.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">
  <rect width="96" height="96" rx="48" fill="#FFF7ED"/>
  <circle cx="48" cy="48" r="46" stroke="#EA580C" stroke-width="4"/>
  <rect x="30" y="26" width="36" height="44" rx="5" fill="#0A0F1A"/>
  <path d="M38 40H58M38 50H58M38 60H50" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round"/>
  <circle cx="62" cy="62" r="10" fill="#0056D2"/>
  <path d="M58 62L61 65L66 59" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`,
  },
  {
    id: 'ui-cta-button',
    folder: 'ui-components',
    filename: 'component-primary-cta.svg',
    title: 'Primary Verification CTA',
    description: 'Standardized WCAG AA orange verification button (>= 44px touch target).',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 64" fill="none">
  <rect x="10" y="10" width="240" height="44" rx="8" fill="#EA580C"/>
  <circle cx="36" cy="32" r="9" stroke="#FFFFFF" stroke-width="2"/>
  <circle cx="36" cy="32" r="3" fill="#FFFFFF"/>
  <text x="56" y="37" fill="#FFFFFF" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="14" font-weight="700">Verify Face &amp; Wi-Fi Check-In</text>
</svg>`,
  },
  {
    id: 'ui-wifi-card',
    folder: 'ui-components',
    filename: 'component-wifi-presence.svg',
    title: 'Wi-Fi Presence Telemetry Element',
    description: 'Standardized campus AP and geofence verification strip.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 76" fill="none">
  <rect x="1" y="1" width="318" height="74" rx="10" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
  <circle cx="36" cy="38" r="18" fill="#EFF6FF"/>
  <path d="M27 36C32 31 40 31 45 36M30 40C33.3 36.8 38.7 36.8 42 40M36 44H36.01" stroke="#0056D2" stroke-width="2.5" stroke-linecap="round"/>
  <text x="66" y="33" fill="#0A0F1A" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="14" font-weight="700">UDSM-CoICT-5GHz Connected</text>
  <text x="66" y="52" fill="#475569" font-family="JetBrains Mono, monospace" font-size="11">Kijitonyama Beacon · 42m radius</text>
  <rect x="242" y="25" width="60" height="26" rx="6" fill="#0056D2"/>
  <text x="255" y="42" fill="#FFFFFF" font-family="DM Sans, Arial, sans-serif" font-size="11" font-weight="700">ACTIVE</text>
</svg>`,
  },
  {
    id: 'ui-liveness-reticle',
    folder: 'ui-components',
    filename: 'component-liveness-reticle.svg',
    title: 'Facial Liveness Guide Reticle',
    description: 'Camera overlay guide ensuring optimal lighting, single face framing, and liveness motion.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
  <rect width="240" height="240" rx="16" fill="#0A0F1A"/>
  <path d="M28 56V28H56M184 28H212V56M212 184V212H184M56 212H28V184" stroke="#EA580C" stroke-width="4" stroke-linecap="round"/>
  <ellipse cx="120" cy="116" rx="54" ry="70" stroke="#0056D2" stroke-width="3" stroke-dasharray="8 6"/>
  <text x="58" y="222" fill="#FFFFFF" font-family="DM Sans, Arial, sans-serif" font-size="11" font-weight="600">Center face inside guide</text>
</svg>`,
  },
  {
    id: 'ui-remark-matrix',
    folder: 'ui-components',
    filename: 'component-remark-bands.svg',
    title: 'Attendance Remark Band Gauge',
    description: 'Standardized UDSM attendance eligibility scale (Excellent down to At risk).',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 84" fill="none">
  <rect x="1" y="1" width="318" height="82" rx="10" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
  <text x="16" y="28" fill="#0A0F1A" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="13" font-weight="700">Term Attendance Standing</text>
  <text x="262" y="28" fill="#0056D2" font-family="JetBrains Mono, monospace" font-size="14" font-weight="700">92.4%</text>
  <rect x="16" y="42" width="288" height="10" rx="5" fill="#E2E8F0"/>
  <rect x="16" y="42" width="266" height="10" rx="5" fill="#0056D2"/>
  <text x="16" y="69" fill="#475569" font-family="DM Sans, Arial, sans-serif" font-size="11">Remark: Excellent · Eligible for Examinations</text>
</svg>`,
  },
];

export const DESIGN_TOKENS_JSON = {
  brand: 'UDSM Smart Academic Presence Verification System',
  institution: 'University of Dar es Salaam (CoICT)',
  palette: {
    primaryBlue: '#0056D2',
    primaryBlack: '#0A0F1A',
    accentOrange: '#EA580C',
    canvasBackground: '#F6F8FB',
    surfaceCard: '#FFFFFF',
    hairlineBorder: '#E2E8F0',
    textMuted: '#475569',
  },
  typography: {
    display: 'Plus Jakarta Sans',
    body: 'DM Sans',
    tabularMono: 'JetBrains Mono',
  },
  accessibility: {
    minimumTouchTargetPx: 44,
    contrastTarget: 'WCAG AA (4.5:1 body, 3:1 large)',
    focusRingColor: '#EA580C',
  },
};

export async function downloadAssetKitZip(): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('udsm-presence-asset-kit');
  if (!root) return;

  for (const asset of ESSENTIAL_ASSETS) {
    const folder = root.folder(asset.folder);
    folder?.file(asset.filename, asset.svg);
  }

  const uiFolder = root.folder('ui-components');
  uiFolder?.file('design-tokens.json', JSON.stringify(DESIGN_TOKENS_JSON, null, 2));

  const componentSheetHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>UDSM Presence — Standardized UI Component Kit</title>
  <style>
    body { font-family: 'DM Sans', system-ui, sans-serif; background: #F6F8FB; color: #0A0F1A; margin: 0; padding: 32px; }
    h1 { font-size: 24px; margin-bottom: 8px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 20px; margin-top: 24px; }
    .card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 20px; }
    .btn-orange { background: #EA580C; color: #FFFFFF; border: none; border-radius: 8px; padding: 12px 20px; font-weight: 700; cursor: pointer; }
    .btn-blue { background: #0056D2; color: #FFFFFF; border: none; border-radius: 8px; padding: 12px 20px; font-weight: 700; cursor: pointer; }
    .btn-black { background: #0A0F1A; color: #FFFFFF; border: none; border-radius: 8px; padding: 12px 20px; font-weight: 700; cursor: pointer; }
  </style>
</head>
<body>
  <h1>UDSM Smart Attendance — Standardized UI Kit</h1>
  <p>Minimalist accessible components using Blue (#0056D2), Black (#0A0F1A), and Orange (#EA580C).</p>
  <div class="grid">
    <div class="card">
      <h3>Primary Actions</h3>
      <button class="btn-orange">Verify Check-In</button>
      <button class="btn-blue" style="margin-left:8px;">Open Session</button>
      <button class="btn-black" style="margin-top:8px;">Export CSV</button>
    </div>
    <div class="card">
      <h3>Color Tokens</h3>
      <p><strong>Blue:</strong> #0056D2</p>
      <p><strong>Black:</strong> #0A0F1A</p>
      <p><strong>Orange:</strong> #EA580C</p>
    </div>
  </div>
</body>
</html>`;

  uiFolder?.file('components-sheet.html', componentSheetHtml);

  root.file(
    'README.md',
    `# UDSM Smart Presence Asset Kit\n\nIncludes official logos, role profile icons, and standardized accessible UI components in Blue (#0056D2), Black (#0A0F1A), and Orange (#EA580C).\n\nFolders:\n- logos/\n- profile-icons/\n- ui-components/\n`
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'udsm-presence-asset-kit.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
