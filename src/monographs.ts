import 'katex/dist/katex.min.css';
import './monographs.css';
import katex from 'katex';
import { marked } from 'marked';

import mdReadme from '../docs/monographs/README.md?raw';
import md01 from '../docs/monographs/01-orbital-geometry-and-hover-energetics.md?raw';
import md02 from '../docs/monographs/02-apsidal-braking-and-net-capture.md?raw';
import md03 from '../docs/monographs/03-contactless-electromagnetic-manipulation.md?raw';
import md04 from '../docs/monographs/04-end-of-life-disposal-energetics.md?raw';
import md05 from '../docs/monographs/05-v1-audit-and-v2-physics-mvp.md?raw';

interface MonographEntry {
  id: string;
  code: string;
  shortTitle: string;
  fileName: string;
  markdown: string;
}

const VOLUMES: MonographEntry[] = [
  {
    id: 'overview',
    code: 'INDEX',
    shortTitle: 'Series Overview & Guide',
    fileName: 'README.md',
    markdown: mdReadme,
  },
  {
    id: '01-orbital-geometry',
    code: 'VOL. 01',
    shortTitle: 'Orbital Geometry, Hover Energetics & J₂ Precession',
    fileName: '01-orbital-geometry-and-hover-energetics.md',
    markdown: md01,
  },
  {
    id: '02-apsidal-braking',
    code: 'VOL. 02',
    shortTitle: 'Apsidal Braking & Hypervelocity Net Capture',
    fileName: '02-apsidal-braking-and-net-capture.md',
    markdown: md02,
  },
  {
    id: '03-electromagnetic',
    code: 'VOL. 03',
    shortTitle: 'Contactless Electromagnetic Manipulation (r⁻⁶ / r⁻⁷)',
    fileName: '03-contactless-electromagnetic-manipulation.md',
    markdown: md03,
  },
  {
    id: '04-disposal-energetics',
    code: 'VOL. 04',
    shortTitle: 'Disposal Energetics: Demise vs. Solar Ejection',
    fileName: '04-end-of-life-disposal-energetics.md',
    markdown: md04,
  },
  {
    id: '05-v2-mvp',
    code: 'VOL. 05',
    shortTitle: 'Professor Systems Audit & v2 Physics MVP',
    fileName: '05-v1-audit-and-v2-physics-mvp.md',
    markdown: md05,
  },
];

/**
 * Safely renders Markdown containing LaTeX display ($$...$$) and inline ($...$) math
 * without letting the Markdown parser corrupt underscores, backslashes, or braces.
 */
function renderMarkdownWithMath(rawMd: string): string {
  const mathTokens: { key: string; tex: string; display: boolean }[] = [];

  // Temporarily protect fenced code blocks and inline code spans from math extraction
  const codeTokens: { key: string; raw: string }[] = [];
  let text = rawMd.replace(/```[\s\S]*?```/g, (m) => {
    const key = `@@CODEBLOCK_${codeTokens.length}@@`;
    codeTokens.push({ key, raw: m });
    return key;
  });
  text = text.replace(/`[^`\n]+`/g, (m) => {
    const key = `@@INLINECODE_${codeTokens.length}@@`;
    codeTokens.push({ key, raw: m });
    return key;
  });

  // Extract display math blocks $$...$$
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex: string) => {
    const key = `@@MATHBLOCK_${mathTokens.length}@@`;
    mathTokens.push({ key, tex: tex.trim(), display: true });
    return `\n\n${key}\n\n`;
  });

  // Extract inline math $...$ (escaped \$ currency symbols are ignored by lookbehind)
  text = text.replace(/(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)(?<!\\)\$/g, (_full, tex: string) => {
    const key = `@@MATHINLINE_${mathTokens.length}@@`;
    mathTokens.push({ key, tex: tex.trim(), display: false });
    return key;
  });

  // Restore code spans before Markdown parsing
  for (const ct of codeTokens) {
    text = text.replace(ct.key, () => ct.raw);
  }

  let html = marked.parse(text, { gfm: true, breaks: false }) as string;

  // Replace math placeholders with KaTeX rendered HTML
  for (const mt of mathTokens) {
    const rendered = katex.renderToString(mt.tex, {
      displayMode: mt.display,
      throwOnError: false,
      strict: false,
    });
    if (mt.display) {
      const wrapped = `<div class="math-block">${rendered}</div>`;
      html = html.replace(`<p>${mt.key}</p>`, () => wrapped);
      html = html.replace(mt.key, () => wrapped);
    } else {
      html = html.replace(mt.key, () => rendered);
    }
  }

  // Wrap tables for horizontal responsiveness
  html = html.replace(/<table>/g, '<div class="table-scroll"><table>');
  html = html.replace(/<\/table>/g, '</table></div>');

  return html;
}

function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

const elVolList = document.getElementById('vol-list')!;
const elArticle = document.getElementById('monograph-article')!;
const elTocList = document.getElementById('toc-list')!;
const elPager = document.getElementById('pager-nav')!;
const elThemeBtn = document.getElementById('btn-theme-toggle')!;

let currentVolumeId = '01-orbital-geometry';

function resolveHashToVolume(): string {
  const hash = window.location.hash.replace(/^#/, '').trim();
  const match = VOLUMES.find((v) => v.id === hash);
  return match ? match.id : '01-orbital-geometry';
}

function renderSidebar(): void {
  elVolList.innerHTML = '';
  for (const vol of VOLUMES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `vol-btn${vol.id === currentVolumeId ? ' active' : ''}`;
    btn.id = `nav-${vol.id}`;
    btn.innerHTML = `
      <span class="vol-code">${vol.code}</span>
      <span class="vol-name">${vol.shortTitle}</span>
    `;
    btn.addEventListener('click', () => selectVolume(vol.id, true));
    elVolList.appendChild(btn);
  }
}

function buildTocAndWireLinks(): void {
  elTocList.innerHTML = '';
  const headings = elArticle.querySelectorAll<HTMLHeadingElement>('h2, h3');
  const seen = new Map<string, number>();

  headings.forEach((h) => {
    const clone = h.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.katex-mathml').forEach((m) => m.remove());
    const cleanText = clone.textContent ?? 'section';

    const base = slugify(cleanText);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const id = n === 1 ? base : `${base}-${n}`;
    h.id = id;

    const a = document.createElement('a');
    a.href = `#${id}`;
    a.className = `toc-link ${h.tagName === 'H3' ? 'depth-3' : 'depth-2'}`;
    a.innerHTML = h.innerHTML;
    a.addEventListener('click', (e) => {
      e.preventDefault();
      h.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    elTocList.appendChild(a);
  });

  // Intercept relative monograph .md links (e.g. from README index) and file:// links
  elArticle.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((link) => {
    const href = link.getAttribute('href') ?? '';
    if (href.endsWith('.md')) {
      const target = VOLUMES.find((v) => href.endsWith(v.fileName));
      if (target) {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          selectVolume(target.id, true);
        });
      }
    } else if (href.startsWith('file:///')) {
      // Rewrite local repo links to GitHub source URL cleanly
      const rel = href.split('/debris1/')[1];
      if (rel) {
        link.href = `https://github.com/CorelliaLab/debris1/blob/main/${rel}`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
    }
  });
}

function renderPager(): void {
  const idx = VOLUMES.findIndex((v) => v.id === currentVolumeId);
  const prev = idx > 0 ? VOLUMES[idx - 1] : null;
  const next = idx < VOLUMES.length - 1 ? VOLUMES[idx + 1] : null;

  elPager.innerHTML = '';

  if (prev) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pager-btn prev';
    b.innerHTML = `<span class="pager-dir">← Previous (${prev.code})</span><span class="pager-title">${prev.shortTitle}</span>`;
    b.addEventListener('click', () => selectVolume(prev.id, true));
    elPager.appendChild(b);
  } else {
    elPager.appendChild(document.createElement('div'));
  }

  if (next) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pager-btn next';
    b.innerHTML = `<span class="pager-dir">Next (${next.code}) →</span><span class="pager-title">${next.shortTitle}</span>`;
    b.addEventListener('click', () => selectVolume(next.id, true));
    elPager.appendChild(b);
  }
}

function selectVolume(id: string, pushHash: boolean): void {
  const vol = VOLUMES.find((v) => v.id === id) ?? VOLUMES[0];
  currentVolumeId = vol.id;

  if (pushHash && window.location.hash !== `#${vol.id}`) {
    history.replaceState(null, '', `#${vol.id}`);
  }

  elArticle.innerHTML = renderMarkdownWithMath(vol.markdown);
  renderSidebar();
  buildTocAndWireLinks();
  renderPager();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

// Theme toggle (Dark Aerospace Lab <-> Light Paper Print)
elThemeBtn.addEventListener('click', () => {
  const html = document.documentElement;
  const isPaper = html.dataset.theme === 'paper';
  html.dataset.theme = isPaper ? 'dark' : 'paper';
  elThemeBtn.textContent = isPaper ? 'Paper Theme' : 'Dark Theme';
});

window.addEventListener('hashchange', () => {
  const id = resolveHashToVolume();
  if (id !== currentVolumeId) {
    selectVolume(id, false);
  }
});

selectVolume(resolveHashToVolume(), false);
