// MBH live: the site opens a prefilled GitHub issue in ops11141/alla;
// a GitHub Actions workflow runs yt-dlp + ffmpeg there and uploads the MP4
// to the rolling "mbh-clips" release. This page polls that release and
// shows the download button when the clip appears. No app, no subscription.
const REPO = 'ops11141/alla';
const $ = id => document.getElementById(id);
const els = { url: $('url'), start: $('start'), end: $('end'), quality: $('quality'), go: $('go'), infoBtn: $('infoBtn'), status: $('status'), bar: $('bar'), title: $('title'), result: $('result') };
let polling = null;

function setStatus(t, pct) {
  els.status.textContent = t;
  if (pct != null) els.bar.style.width = Math.max(0, Math.min(100, pct)) + '%';
}
function parseTime(s) {
  s = String(s || '').trim();
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const p = s.split(':').map(Number);
  if (p.some(isNaN) || p.length > 3) return null;
  return p.reduce((a, v) => a * 60 + v, 0);
}
function videoId(input) {
  const s = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|\/shorts\/|\/live\/|\/embed\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

async function loadInfo() {
  const id = videoId(els.url.value);
  if (!id) { setStatus('⚠️ الصق رابط يوتيوب صحيحًا أولًا', 0); return; }
  els.infoBtn.disabled = true;
  try {
    const r = await fetch('https://www.youtube.com/oembed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id) + '&format=json');
    if (!r.ok) throw new Error('oembed ' + r.status);
    const j = await r.json();
    els.title.textContent = j.title || '';
    setStatus('جاهز. حدّد البداية والنهاية ثم اضغط استخراج.', 10);
  } catch (e) {
    els.title.textContent = '';
    setStatus('تعذر جلب العنوان، لكن تقدر تكمل الاستخراج.', 10);
  } finally {
    els.infoBtn.disabled = false;
  }
}

function showClip(asset) {
  const mb = (asset.size / 1048576).toFixed(1);
  els.result.innerHTML =
    '<a class="download" href="' + asset.browser_download_url + '">تنزيل المقطع MP4 (' + mb + ' ميغا)</a>' +
    '<video controls playsinline src="' + asset.browser_download_url + '"></video>';
  setStatus('تم ✅ المقطع جاهز للتنزيل.', 100);
  try { localStorage.removeItem('mbh-job'); } catch (e) {}
}

function pollForClip(job, startedAt) {
  clearInterval(polling);
  const assetName = 'mbh-' + job + '.mp4';
  let tries = 0;
  const check = async () => {
    tries++;
    const mins = Math.floor((Date.now() - startedAt) / 60000);
    setStatus('جارٍ قصّ المقطع على GitHub… انتظر هنا، يظهر زر التنزيل تلقائيًا عند الجاهزية. (مرّت ' + mins + ' دقيقة تقريبًا)', Math.min(90, 20 + tries * 3));
    try {
      const r = await fetch('https://api.github.com/repos/' + REPO + '/releases/tags/mbh-clips', {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      });
      if (r.ok) {
        const j = await r.json();
        const asset = (j.assets || []).find(a => a.name === assetName);
        if (asset) {
          clearInterval(polling);
          els.go.disabled = false;
          showClip(asset);
          return;
        }
      }
    } catch (e) { /* keep polling */ }
    if (Date.now() - startedAt > 20 * 60 * 1000) {
      clearInterval(polling);
      els.go.disabled = false;
      setStatus('⚠️ تأخر المقطع أكثر من 20 دقيقة. تأكد أنك ضغطت Submit new issue في GitHub وأنت مسجل دخولك بحساب ops11141، ثم جرّب مرة أخرى.', 0);
      try { localStorage.removeItem('mbh-job'); } catch (e) {}
    }
  };
  check();
  polling = setInterval(check, 15000);
}

function extract() {
  const id = videoId(els.url.value);
  if (!id) { setStatus('⚠️ الصق رابط يوتيوب صحيحًا أولًا', 0); return; }
  const start = parseTime(els.start.value);
  const end = parseTime(els.end.value);
  if (start == null || end == null || end <= start) { setStatus('⚠️ تأكد من وقت البداية والنهاية، مثل 32:30 و34:00', 0); return; }
  if (end - start > 1800) { setStatus('⚠️ الحد الأقصى للمقطع 30 دقيقة', 0); return; }
  const job = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const q = new URLSearchParams({
    template: 'mbh.yml',
    title: 'MBH-' + job,
    url: 'https://www.youtube.com/watch?v=' + id,
    start: els.start.value.trim(),
    end: els.end.value.trim(),
    quality: els.quality.value + 'p',
  });
  els.result.innerHTML = '';
  els.go.disabled = true;
  try { localStorage.setItem('mbh-job', JSON.stringify({ job, at: Date.now() })); } catch (e) {}
  window.open('https://github.com/' + REPO + '/issues/new?' + q.toString(), '_blank');
  setStatus('فتحت لك صفحة GitHub: اضغط Submit new issue (لازم تكون مسجل دخولك بحساب ops11141) ثم ارجع هنا وانتظر زر التنزيل.', 20);
  pollForClip(job, Date.now());
}

els.infoBtn.addEventListener('click', loadInfo);
els.go.addEventListener('click', extract);
$('cancel').addEventListener('click', () => {
  clearInterval(polling);
  els.go.disabled = false;
  try { localStorage.removeItem('mbh-job'); } catch (e) {}
  setStatus('أُلغي الانتظار. تقدر تبدأ من جديد.', 0);
});

// Resume waiting after a refresh
try {
  const saved = JSON.parse(localStorage.getItem('mbh-job') || 'null');
  if (saved && saved.job && Date.now() - saved.at < 20 * 60 * 1000) {
    els.go.disabled = true;
    pollForClip(saved.job, saved.at);
  }
} catch (e) {}
