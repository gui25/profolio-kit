import type { Site } from '../site/schema.ts';
import { escapeHtml as esc, profile, type Copy } from '../profile.ts';
import { icon } from '../icons.ts';
import { tracks, duration, formatTime } from './tracks.ts';

export const sourceFiles = ['player', 'assembly', 'audio'] as const;

/** A functional player composed of independent planes in a single 3D scene. */
export function demo({ demo: t }: Copy, waveforms: readonly string[], site?: Site) {
  return `<figure class="demo" dir="ltr" aria-label="${esc(t.label)}">
 <div class="stage">
  <div class="perspective">
   <div class="float">
    <div class="assembly">
     <div class="shell">
       <div class="chrome" aria-hidden="true">
        <span class="traffic"><i></i><i></i><i></i></span>
        <span class="address">${icon('globe', site?.icons)}${esc(site?.player.address ?? 'profolio-kit / demo')}</span>
        <span class="split"></span>
       </div>
       <div class="scaffold" aria-hidden="true"></div>
     </div>
     <div class="artwork" aria-hidden="true"><div class="cover"></div></div>
     <div class="titles">
       <span class="artist" aria-hidden="true">${icon('signal', site?.icons)}${esc(site?.player.artist ?? profile.name)}</span>
       <bdi class="track-name" data-tracks="${esc(JSON.stringify(site?.player.tracks ?? tracks))}" lang="en" aria-live="polite">${esc(site?.player.tracks[0] ?? tracks[0])}</bdi>
     </div>
     <div class="transport">
       <button class="skip-track" id="previous" aria-label="${esc(t.previous)}">${icon('back', site?.icons)}</button>
       <div class="play-slot">
         <button id="listen" aria-label="${esc(t.play)}" data-play="${esc(t.play)}" data-pause="${esc(t.pause)}">${icon('play', site?.icons)}${icon('pause', site?.icons)}</button>
       </div>
       <button class="skip-track" id="next" aria-label="${esc(t.next)}">${icon('next', site?.icons)}</button>
       <div class="scrubber">
        <svg viewBox="0 0 240 48" preserveAspectRatio="none" aria-hidden="true"><defs>
          ${waveforms.map((path, i) => `<path id="wave-${i}" d="${path}"/>`).join('')}
          <linearGradient id="playback-progress" gradientUnits="userSpaceOnUse" x2="240" y2="0">
           <stop offset="0" stop-color="var(--tone)"/><stop offset="0" stop-color="#b5b5b7"/>
          </linearGradient>
         </defs>
         <use href="#wave-0" stroke="url(#playback-progress)"/>
        </svg>
        <input id="playhead" type="range" aria-label="${esc(t.seek)}" min="0" max="${duration - 0.1}" value="0" step=".1" aria-valuetext="0:00 / ${formatTime(duration)}">
       </div>
       <span class="timer" aria-hidden="true">${formatTime(duration)}</span>
       <div class="handles" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
       <svg class="cursor-demo" aria-hidden="true" viewBox="0 0 36 42"><path d="M3 2 33 25l-14 1-7 12Z" fill="white" stroke="#161616" stroke-width="2.6" stroke-linejoin="round"/></svg>
     </div>
    </div>
   </div>
  </div>
  <svg class="wire" aria-hidden="true" viewBox="0 0 100 95" preserveAspectRatio="none">
    <path pathLength="1" d="M22 9v5Q22 17 25 17h7q3 0 3 3v3"/>
    <circle cx="35" cy="23" r=".86"/>
  </svg>
  <button class="code-tag" title="${esc(t.code)}" data-dialog="source" aria-label="${esc(t.code)} · player.ts" aria-haspopup="dialog">${icon('code', site?.icons)}<span>player.ts</span></button>
 </div>
 <div class="demo-tools" role="group" aria-label="${esc(t.label)}">
   <button id="replay" aria-label="${esc(t.replay)}">${icon('replay', site?.icons)}<bdi>${esc(t.replay)}</bdi></button>
   <span class="divider"></span>
   <button id="layers" aria-label="${esc(t.layers)}" data-layers="${esc(t.layers)}" data-join="${esc(t.join)}" aria-pressed="false">${icon('layers', site?.icons)}</button>
   <button id="motion" data-resume="${esc(t.motionPlay)}" data-stop="${esc(t.motionPause)}" aria-label="${esc(t.motionPause)}">${icon('pause', site?.icons)}${icon('play', site?.icons)}</button>
 </div>
 </figure>`;
}

export function codeDialog(t: Copy, site?: Site) {
  return `<dialog id="source" aria-label="${esc(t.demo.code)}" dir="ltr">
 <div class="code-window">
  <div class="code-top">
    <div class="code-files" lang="en">${sourceFiles.map((name, index) => `<button aria-label="${name}.ts" data-file="${name}" aria-pressed="${!index}">${name}<span class="extension">.ts</span></button>`).join('')}</div>
    <form method="dialog"><button class="icon-button" aria-label="${esc(t.close)}">${icon('close', site?.icons)}</button></form>
  </div>
  <pre tabindex="0" lang="en"><code></code></pre>
 </div>
 </dialog>`;
}
