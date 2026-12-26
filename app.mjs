import { models, estimate, readGGUF } from './fit.mjs';
import { contextsFor, reservesFor, ramChoices, parseFragment, fragment } from './scenario.mjs';

const $ = id => document.getElementById(id);
const number = n => n.toLocaleString('en-US');
const mib = n => number(n) + ' MiB';
const label = n => n % 1024 === 0 ? n / 1024 + 'K' : number(n);
const fileHint = 'Files stay on your device. We read up to 16 MiB locally.';
const ram = () => Number($('ram').value);
const reserve = () => Number($('reserve').value);
let model = models[0], contexts, copyText, shareURL, generation = 0;
$('model').replaceChildren(...models.map(m => new Option(m.name + ' · Q4_K_M', m.id)));
for (const size of ramChoices) $('ram').add(new Option(size + ' GiB', size));

function setReserve() {
  $('reserve').replaceChildren(...reservesFor(ram()).map(n => new Option(n + ' GiB', n)));
}
function setContext(target) {
  contexts = contextsFor(model);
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
  const hash = fragment(model, ram(), ctx, reserve());
  shareURL = 'https://rishixgamer.github.io/slipstream-mac/' + hash;
  $('share').hidden = !hash;
  const name = model.name + (model.id === 'custom' ? ' (' + mib(x.weights) + ' file)' : ' Instruct Q4_K_M');
  copyText = 'Slipstream estimate · ' + name + ' · ' + ram() + ' GiB Mac · ' + number(ctx) +
    ' tokens\n' + mib(x.weights) + ' weights + ' + mib(x.cache) + ' KV cache + ' + mib(x.scratch) +
    ' workspace + ' + mib(x.reserve) + ' reserve. ' + headline + '.\n' + shareURL;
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
async function copy(text, message) {
  const current = copyText;
  try {
    await navigator.clipboard.writeText(text);
    if (current === copyText) $('copied').textContent = message;
  } catch {
    if (current === copyText) $('copied').textContent = text;
  }
}
$('copy').onclick = () => copy(copyText, 'Estimate copied.');
$('share').onclick = () => copy(shareURL, 'Link copied. It opens this preset with your settings.');
function reset() {
  $('ram').value = '8';
  setReserve();
  preset('q7', 8192);
}
$('reset').onclick = reset;
reset();

// Open the example and method when someone follows a direct link.
function showSection() {
  const settings = parseFragment(location.hash);
  if (settings) {
    $('ram').value = settings.ram;
    setReserve();
    $('reserve').value = settings.reserve;
    preset(settings.model.id, settings.context);
    document.querySelector('.tool').scrollIntoView({ block: 'nearest' });
    return;
  }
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
