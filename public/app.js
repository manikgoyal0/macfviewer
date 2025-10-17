// public/app.js
// Updated: show video thumbnails as paused frames with a play icon,
// open lightbox with full playback controls on click (no new tab).

async function fetchList() {
  const res = await fetch('/api/list');
  const data = await res.json();
  if (!data.success) return [];
  return data.items;
}

function fmtBytes(bytes){
  if(bytes === 0) return '0 B';
  const k = 1024; const sizes = ['B','KB','MB','GB','TB'];
  const i = Math.floor(Math.log(bytes)/Math.log(k));
  return parseFloat((bytes/Math.pow(k,i)).toFixed(2)) + ' ' + sizes[i];
}

function makeCard(item){
  const el = document.createElement('div'); el.className = 'card';

  const thumbBox = document.createElement('div'); thumbBox.className = 'thumb';
  let media;
  if(item.kind === 'image'){
    media = document.createElement('img');
    media.className='thumb-media';
    media.src = item.url;
    media.alt = item.name;
    media.loading = 'lazy';
  } else if(item.kind === 'video'){
    // create a <video> element that stays paused (shows first frame) as thumbnail
    media = document.createElement('video');
    media.className='thumb-media video-thumb';
    media.src = item.url;
    media.preload = 'metadata';
    media.muted = true;          // muted so browsers will allow frame capture if they choose
    media.playsInline = true;
    media.controls = false;
    media.autoplay = false;
    // ensure it's paused and show the first frame when metadata loads
    media.addEventListener('loadeddata', () => {
      try {
        // seek a tiny bit (some browsers need this to render first frame)
        if (media.duration && media.duration > 0) {
          media.currentTime = Math.min(0.05, media.duration / 10);
        }
      } catch (e) {
        // ignore seeking errors
      }
      media.pause();
    });
    // show a play icon overlay
    const playIcon = document.createElement('div');
    playIcon.className = 'video-play-icon';
    el.appendChild(playIcon);
  } else {
    media = document.createElement('div');
    media.className='thumb-media other';
    media.textContent = item.mime.split('/')[0];
  }
  thumbBox.appendChild(media);

  const overlay = document.createElement('div'); overlay.className = 'overlay';
  overlay.innerHTML = `<div class="oname">${escapeHtml(item.name)}</div><div class="osize">${fmtBytes(item.size)}</div>`;
  el.appendChild(thumbBox);
  el.appendChild(overlay);

  // open lightbox (no new tab) - for videos open with playback controls
  el.addEventListener('click', ()=> openLightbox(item));
  el.tabIndex = 0;
  el.addEventListener('keydown', (e)=> { if (e.key === 'Enter') openLightbox(item); });

  return el;
}

function escapeHtml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

async function render(){
  const items = await fetchList();
  window._items = items;
  updateGrid(items);
}

function updateGrid(items){
  const grid = document.getElementById('grid');
  const empty = document.getElementById('empty');
  grid.innerHTML = '';
  if(!items || items.length===0){ empty.style.display='block'; return; }
  empty.style.display='none';
  for(const it of items){ grid.appendChild(makeCard(it)); }
}
function applyFilters(){
  let items = window._items || [];
  const q = document.getElementById('search').value.trim().toLowerCase();
  const s = document.getElementById('sort').value;
  
  // Filter by search query
  if(q){ items = items.filter(it => it.name.toLowerCase().includes(q)); }
  
  // Sorting logic
  if(s === 'mtime_desc') items.sort((a, b) => b.mtime - a.mtime);               // Newest first
  if(s === 'mtime_asc') items.sort((a, b) => a.mtime - b.mtime);                 // Oldest first
  if(s === 'name_asc') items.sort((a, b) => a.name.localeCompare(b.name));       // Name A→Z
  if(s === 'name_desc') items.sort((a, b) => b.name.localeCompare(a.name));     // Name Z→A
  if(s === 'size_asc') items.sort((a, b) => a.size - b.size);                   // Smallest file size first
  if(s === 'size_desc') items.sort((a, b) => b.size - a.size);                  // Largest file size first
  
  updateGrid(items);
}

// Lightbox logic: supports playing video with controls
function openLightbox(item) {
  const lb = document.getElementById('lightbox');
  const mediaWrap = document.getElementById('lb-media');
  const caption = document.getElementById('lb-caption');
  const zoomBtn = document.getElementById('lb-zoom');

  mediaWrap.innerHTML = ''; // Clear existing content
  zoomBtn && zoomBtn.setAttribute('aria-pressed', 'false');
  zoomBtn && (zoomBtn.textContent = 'Actual size');

  if (item.kind === 'image') {
    const img = document.createElement('img');
    img.src = item.url;
    img.alt = item.name;
    img.className = 'lb-img';
    img.onload = () => setFitMode(img); // Ensure image is loaded before setting fit mode
    img.addEventListener('dblclick', () => toggleZoom(img)); // Double-click to toggle zoom
    mediaWrap.appendChild(img); // Append image to the mediaWrap
  } else if (item.kind === 'video') {
    const v = document.createElement('video');
    v.src = item.url;
    v.controls = true;
    v.autoplay = true;
    v.className = 'lb-video';
    v.playsInline = true;
    v.preload = 'metadata';
    // Play video when it is ready
    v.addEventListener('canplay', () => {
      try {
        v.play().catch(() => {}); // Play video when possible
      } catch (e) {}
    });
    mediaWrap.appendChild(v);
    // Focus on the video controls for better accessibility
    setTimeout(() => v.focus(), 50);
  } else {
    const d = document.createElement('div');
    d.textContent = item.name;
    d.className = 'lb-other';
    mediaWrap.appendChild(d);
  }

  // Update the caption (name + size of the file)
  caption.textContent = item.name + ' — ' + fmtBytes(item.size);
  lb.classList.remove('hidden');
  lb.setAttribute('aria-hidden', 'false');

  setTimeout(() => {
    document.getElementById('lb-media').focus(); // Focus on media wrap for accessibility
  }, 10);
}


function setFitMode(img){
  img.classList.remove('actual');
  img.style.maxWidth = '100%';
  img.style.maxHeight = '80vh';
  const btn = document.getElementById('lb-zoom');
  if(btn){ btn.textContent = 'Actual size'; btn.setAttribute('aria-pressed','false'); }
}

function setActualMode(img){
  img.classList.add('actual');
  img.style.maxWidth = 'none';
  img.style.maxHeight = 'none';
  const btn = document.getElementById('lb-zoom');
  if(btn){ btn.textContent = 'Fit to screen'; btn.setAttribute('aria-pressed','true'); }
}

function toggleZoom(img){
  if(!img) return;
  const isActual = img.classList.contains('actual');
  if(isActual) setFitMode(img); else setActualMode(img);
}

function closeLightbox(){
  const lb = document.getElementById('lightbox');
  const mediaWrap = document.getElementById('lb-media');
  // stop any playing media to free resources
  const video = mediaWrap.querySelector('video');
  const img = mediaWrap.querySelector('img');
  if(video){
    try { video.pause(); video.removeAttribute('src'); video.load(); } catch(e) {}
  }
  if(img){
    try { img.removeAttribute('src'); } catch(e) {}
  }
  mediaWrap.innerHTML = '';
  lb.classList.add('hidden');
  lb.setAttribute('aria-hidden', 'true');
}

// Wire events on load
window.addEventListener('load', async ()=>{
  await render();
  document.getElementById('search').addEventListener('input', applyFilters);
  document.getElementById('sort').addEventListener('change', applyFilters);

  // Lightbox controls (if present in DOM)
  const closeBtn = document.getElementById('lb-close');
  const backdrop = document.getElementById('lb-backdrop');
  const zoomBtn = document.getElementById('lb-zoom');
  closeBtn && closeBtn.addEventListener('click', closeLightbox);
  backdrop && backdrop.addEventListener('click', closeLightbox);
  zoomBtn && zoomBtn.addEventListener('click', ()=>{
    const img = document.querySelector('.lb-img');
    if(!img) return;
    toggleZoom(img);
  });
  document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') closeLightbox(); });
});
