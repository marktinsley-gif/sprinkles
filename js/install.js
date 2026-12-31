// The Install button on the start page. Chrome and Edge can show their own install prompt, which the page has to
// catch early and keep; everywhere else the button opens the steps for that phone or computer.
const STEPS = {
  iphone: ['iPhone or iPad', ['Open this page in <b>Safari</b>.', 'Tap <b>Share</b> (a square with an arrow pointing up). If you can’t see it, tap the <b>three dots</b> by the address first.', 'Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.']],
  android: ['Android', ['Open this page in <b>Chrome</b>.', 'Tap the <b>three dots</b> at the top right.', 'Tap <b>Add to Home screen</b>, then <b>Install</b>.']],
  mac: ['Mac', ['In <b>Safari</b>, open the <b>File</b> menu and choose <b>Add to Dock</b>.', 'Or in <b>Chrome</b> or <b>Edge</b>, click the install icon at the right of the address bar.']],
  computer: ['Windows and other computers', ['Open this page in <b>Chrome</b> or <b>Edge</b>.', 'Click the install icon at the right of the address bar, then <b>Install</b>.']],
};
let prompt = null, done = false;
function device({ userAgent: ua, maxTouchPoints: touch } = navigator) { // iPads call themselves Macs, but only they have a touch screen
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return 'iphone';
  if (/Android/.test(ua)) return 'android';
  return /Macintosh/.test(ua) ? 'mac' : 'computer';
}
export const canInstall = () => !(done || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches);
export const installHtml = () => { const mine = device(), list = ([, s]) => `<ol>${s.map((t) => `<li>${t}</li>`).join('')}</ol>`; return `<h2>Install the game</h2><p>It gets its own icon and opens full screen, like any other app.</p><h3>${STEPS[mine][0]}</h3>${list(STEPS[mine])}${Object.entries(STEPS).filter(([k]) => k !== mine).map(([, v]) => `<details><summary>${v[0]}</summary>${list(v)}</details>`).join('')}`; };
/** Shows the browser's own prompt if it offered one. False: show the steps instead. */
export async function install() { if (!prompt) return false; const p = prompt; prompt = null; await p.prompt(); return true; }
export function watchInstall(redraw) { addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; }); addEventListener('appinstalled', () => { done = true; redraw(); }); }
