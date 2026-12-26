import { models, estimate, readGGUF } from './fit.mjs';

const $ = id => document.getElementById(id);
const number = n => n.toLocaleString('en-US');
const mib = n => number(n) + ' MiB';
const ramChoices = [8, 12, 16, 18, 24, 32, 36, 48, 64, 96, 128, 192, 256, 512];
const steps = [1024, 2048, 4096, 8192, 16384, 32768, 65536, 131072];
const label = n => n % 1024 === 0 ? n / 1024 + 'K' : number(n);
const fileHint = 'Files stay on your device. We read up to 16 MiB locally.';
const ram = () => Number($('ram').value);
const reserve = () => Number($('reserve').value);
let model = models[0], contexts, copyText, generation = 0;
for (const size of ramChoices) $('ram').add(new Option(size + ' GiB', size));

function setReserve() {
  const floor = Math.max(2, ram() / 8);
  const opts = new Set([floor, ...[3, 4, 6, 8, 10, 12, 16, 24, 32, 48, 64, 96, 128].filter(n => n > floor && n < ram())]);
  $('reserve').replaceChildren(...Array.from(opts, n => new Option(n + ' GiB', n)));
}
function setContext(target) {
  const top = Math.min(model.maxContext, 131072);
  contexts = [...new Set([...steps.filter(n => n <= top), top])];
  if (contexts[0] > 128 && contexts.length === 1) contexts.unshift(128);
  $('ctx').max = contexts.length - 1;
  $('ctx').disabled = contexts.length === 1;
  $('ctx').value = Math.max(0, contexts.findLastIndex(n => n <= target));
  $('low').textContent = label(contexts[0]);
  $('high').textContent = label(top);
}
function note(text, error = false) {
  $('fileNote').textContent = text;
  $('fileNote').classList.toggle('error', error);
}
function preset(id, target) {
  generation++;
  $('model').querySelector('[value="custom"]')?.remove();
  model = models.find(m => m.id === id) || models[0];
  $('model').value = model.id;
  $('file').value = '';
  note(fileHint);
  setContext(target);
  render();
}
function draw(x) {
  const scale = 500 / Math.max(ram() * 1024, x.total + x.reserve);
  let pos = 0;
  for (const [key, value] of Object.entries({weights:x.weights,cache:x.cache,scratch:x.scratch,os:x.reserve})) {
    $(key).textContent = mib(value);
    const rect = document.querySelector('rect.' + key);
    rect.setAttribute('x', pos);
    rect.setAttribute('width', Math.max(0, value * scale - 1));
    pos += value * scale;
  }
  $('excess').setAttribute('x', ram() * 1024 * scale);
  $('excess').setAttribute('width', Math.max(0, -x.headroom * scale));
}
function render() {
  const ctx = contexts[+$('ctx').value];
  const x = estimate(model, ram(), ctx, reserve());
  const gap = x.headroom;
  const state = gap < 0 ? 'over' : gap < 512 ? 'close' : 'fits';
  const headline = mib(Math.abs(gap)) + (gap < 0 ? ' over budget' : ' left');
  $('copied').textContent = '';
  $('tokens').textContent = number(ctx) + ' tokens';
  $('ctx').setAttribute('aria-valuetext', $('tokens').textContent);
  $('verdict').textContent = headline;
  $('verdict').className = state;
  $('summary').textContent = mib(x.total) + ' estimated for the model and runtime, with ' + x.reserve/1024 + ' GiB set aside.';
  draw(x);
  $('totalLabel').textContent = 'Total with reserve';
  $('total').textContent = mib(x.total + x.reserve);
  const lower = contexts.findLast(n => n < ctx && estimate(model, ram(), n, reserve()).headroom >= 512);
  $('try').hidden = true;
  if (state === 'fits') {
    $('suggestion').textContent = 'This looks workable on paper. Set aside more memory if you have other apps open.';
  } else {
    $('suggestion').textContent = (state === 'over' ? 'This setup exceeds your budget.' : 'That’s a tight fit. Even a small change in memory use could push it over.') +
      (lower ? ' A shorter context frees up memory.' : ' Try a smaller model.');
    if (lower) {
      $('try').hidden = false;
      $('try').textContent = 'Try ' + number(lower) + ' tokens →';
      $('try').onclick = () => { setContext(lower); render(); $('ctx').focus(); };
    }
  }
  const name = model.name + (model.id === 'custom' ? ' (' + mib(x.weights) + ' file)' : ' Instruct Q4_K_M');
  copyText = 'Slipstream estimate · ' + name + ' · ' + ram() + ' GiB Mac · ' + number(ctx) +
    ' tokens\n' + mib(x.weights) + ' weights + ' + mib(x.cache) + ' KV cache + ' + mib(x.scratch) +
    ' workspace + ' + mib(x.reserve) + ' reserve. ' + headline + '.\nhttps://rishixgamer.github.io/slipstream-mac/';
}
$('model').onchange = () => preset($('model').value, contexts[+$('ctx').value]);
$('ram').onchange = () => { setReserve(); render(); };
$('reserve').onchange = render;
$('ctx').oninput = render;
$('open').onclick = () => $('file').click();
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  const seq = ++generation;
  $('file').value = '';
  note('Reading the header on this device…');
  try {
    const next = await readGGUF(file);
    if (seq !== generation) return;
    const target = contexts[+$('ctx').value];
    model = next;
    $('model').querySelector('[value="custom"]')?.remove();
    $('model').add(new Option(model.name + ' · ' + mib(Math.ceil(model.bytes / 1048576)), 'custom'));
    $('model').value = 'custom';
    note('Using local metadata. No file or filename was sent.');
    setContext(target);
    render();
  } catch (error) {
    if (seq === generation) note(error.message + ' Still showing the previous selection.', true);
  }
};
$('copy').onclick = async () => {
  const text = copyText;
  try {
    await navigator.clipboard.writeText(text);
    if (text === copyText) $('copied').textContent = 'Estimate copied.';
  } catch {
    if (text === copyText) $('copied').textContent = text;
  }
};
function reset() {
  $('ram').value = '8';
  setReserve();
  preset('q7', 8192);
}
$('reset').onclick = reset;
reset();

// Open the example and method when someone follows a direct link.
function showSection() {
  const id = location.hash.slice(1);
  if (id === 'example' || id === 'method') {
    $(id).open = true;
    $(id).scrollIntoView();
  }
}
window.addEventListener('hashchange', showSection);
document.querySelector('a[href="#method"]').addEventListener('click', () => {
  $('method').open = true;
});
showSection();
