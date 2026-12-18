import './video.css';

interface Chapter {
  id: string;
  startSec: number;
  title: string;
  desc: string;
}

const CHAPTERS: Chapter[] = [
  {
    id: 'hook',
    startSec: 0.0,
    title: 'The 17,000 mph Problem',
    desc: 'Slow-motion Kessler breakup: 1 collision spawns 34+ lethal shards.',
  },
  {
    id: 'hover',
    startSec: 16.31,
    title: 'The Catch: No Hovering in Orbit',
    desc: 'Fighting 8.07 m/s² gravity burns an entire tank in minutes → flameout.',
  },
  {
    id: 'detumble',
    startSec: 39.53,
    title: 'Approach 1: Magnetic Detumbling',
    desc: 'Superconducting coils induce eddy currents to arrest spin with zero contact.',
  },
  {
    id: 'capture',
    startSec: 63.53,
    title: 'Approach 1: Net Capture → Point Nemo',
    desc: 'Slow-mo net lock (≤2°/s) followed by a 170 m/s tug burn into SPOUA.',
  },
  {
    id: 'ibs',
    startSec: 81.42,
    title: 'Approach 2: Ion Beam Shepherd',
    desc: 'Focused xenon plasma pushes metal & carbon-fiber clouds alike.',
  },
  {
    id: 'laser',
    startSec: 103.68,
    title: 'Approach 3: Pulsed UV Laser',
    desc: '355 nm ablation nudges swarms down; titanium requires Point Nemo timing.',
  },
  {
    id: 'solar',
    startSec: 126.85,
    title: 'Why Not Throw It Into the Sun?',
    desc: '170 m/s atmosphere de-orbit vs. 21,420 m/s Sun impact (126× harder).',
  },
  {
    id: 'outro',
    startSec: 142.79,
    title: 'J₂ Drift Bonus & Live Workbench',
    desc: '95.8% plane-change fuel saved plus recap of all 3 winning approaches.',
  },
];

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

const video = document.getElementById('explainer-video') as HTMLVideoElement;
const chaptersList = document.getElementById('chapters-list')!;
const liveTime = document.getElementById('live-time-readout')!;
const copyBtn = document.getElementById('btn-copy-link') as HTMLButtonElement;

const chapterButtons: HTMLButtonElement[] = [];

for (const ch of CHAPTERS) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'chapter-btn';
  btn.dataset.start = String(ch.startSec);
  btn.innerHTML = `
    <span class="chapter-ts">${fmtTime(ch.startSec)}</span>
    <span class="chapter-info">
      <span class="chapter-title">${ch.title}</span>
      <span class="chapter-desc">${ch.desc}</span>
    </span>
  `;
  btn.addEventListener('click', () => {
    video.currentTime = ch.startSec;
    void video.play();
    syncActiveChapter(ch.startSec);
  });
  chaptersList.appendChild(btn);
  chapterButtons.push(btn);
}

function syncActiveChapter(t: number): void {
  let activeIdx = 0;
  for (let i = 0; i < CHAPTERS.length; i++) {
    if (t + 0.15 >= CHAPTERS[i].startSec) {
      activeIdx = i;
    }
  }
  chapterButtons.forEach((b, idx) => {
    b.classList.toggle('active', idx === activeIdx);
  });
  const total = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 156.27;
  liveTime.textContent = `${fmtTime(t)} / ${fmtTime(total)}`;
}

video.addEventListener('timeupdate', () => syncActiveChapter(video.currentTime));
video.addEventListener('loadedmetadata', () => syncActiveChapter(video.currentTime));

// Deep-link support: video.html?t=63 or #capture
const params = new URLSearchParams(window.location.search);
const hashId = window.location.hash.replace(/^#/, '');
const tParam = Number(params.get('t'));
if (Number.isFinite(tParam) && tParam > 0) {
  video.addEventListener(
    'loadedmetadata',
    () => {
      video.currentTime = Math.min(video.duration || 156, tParam);
      syncActiveChapter(video.currentTime);
    },
    { once: true }
  );
} else if (hashId) {
  const found = CHAPTERS.find((c) => c.id === hashId);
  if (found) {
    video.addEventListener(
      'loadedmetadata',
      () => {
        video.currentTime = found.startSec;
        syncActiveChapter(found.startSec);
      },
      { once: true }
    );
  }
}

// Playback rate buttons
document.querySelectorAll<HTMLButtonElement>('.speed-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const rate = Number(btn.dataset.rate) || 1;
    video.playbackRate = rate;
    document.querySelectorAll('.speed-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

// Copy share link button
copyBtn.addEventListener('click', async () => {
  const shareUrl = window.location.href.split('#')[0];
  try {
    await navigator.clipboard.writeText(shareUrl);
    copyBtn.textContent = 'Copied!';
    window.setTimeout(() => {
      copyBtn.textContent = 'Copy Link';
    }, 1800);
  } catch {
    copyBtn.textContent = 'Link Ready';
  }
});

syncActiveChapter(0);
