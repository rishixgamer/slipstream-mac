import { profile } from './profile.mjs';
import { compare } from './compare.mjs';
import { models, estimate, readGGUF } from './fit.mjs';
import { contextsFor, reservesFor, ramChoices, parseFragment, fragment } from './scenario.mjs';

const $ = id => document.getElementById(id);
const number = n => n.toLocaleString('en-US');
const mib = n => number(n) + ' MiB';
const label = n => n % 1024 === 0 ? n / 1024 + 'K' : number(n);
const fileHint = 'Your file stays on this device.';
const margin = n => mib(Math.abs(n)) + (n < 0 ? ' over budget' : ' left');
const ram = () => Number($('ram').value);
const reserve = () => Number($('reserve').value);
let model = models[0], contexts, copyText, shareURL, noticeTimer, generation = 0;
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
  $('high').textContent = label(contexts.at(-1));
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
  for (const [key, value] of Object.entries({weights:x.weights, cache:x.cache, scratch:x.scratch, os:x.reserve})) {
    $(key).textContent = mib(value);
  }
  const { columns, capacity, ceiling } = profile(model, ram(), reserve());
  const chart = $('chart');
  const focused = chart.contains(document.activeElement);
  const buttons = columns.map(({ tokens, segments, headroom }, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    const selected = i === +$('ctx').value;
    const alt = number(tokens) + ' tokens, ' + margin(headroom);
    button.setAttribute('aria-label', alt);
    button.setAttribute('aria-pressed', selected);
    button.title = alt;
    const plot = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    plot.setAttribute('viewBox', '0 0 100 ' + ceiling);
    plot.setAttribute('preserveAspectRatio', 'none');
    plot.setAttribute('aria-hidden','true');
    let y = ceiling;
    for (const [key, amount] of Object.entries(segments)) {
      y -= amount;
      const rect = document.createElementNS(plot.namespaceURI,'rect');
      for (const [attr,value] of Object.entries({class:key,x:0,y,width:100,height:amount})) {
        rect.setAttribute(attr, value);
      }
      plot.append(rect);
    }
    const name = document.createElement('span');
    name.textContent = label(tokens);
    button.append(plot, name);
    button.onclick = () => { $('ctx').value = i; render(); };
    return button;
  });
  // Use the same vertical scale for the reference rule and every column.
  const axis = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  axis.setAttribute('class','axis');
  axis.setAttribute('aria-hidden','true');
  const rule = (value, title) => {
    const y = 100 * (1 - value / ceiling) + '%';
    const line = document.createElementNS(axis.namespaceURI,'line');
    line.setAttribute('x1',0);
    line.setAttribute('x2','100%');
    line.setAttribute('y1',y);
    line.setAttribute('y2',y);
    const text = document.createElementNS(axis.namespaceURI,'text');
    text.setAttribute('y',y);
    text.setAttribute('dy',-6);
    text.textContent = title;
    axis.append(line,text);
  };
  rule(capacity, ram() + ' GiB');
  chart.replaceChildren(...buttons, axis);
  if (focused) buttons[+$('ctx').value].focus({preventScroll:true});
}
function showModels(ctx) {
  const rows = compare(ram(), ctx, reserve());
  $('comparisonSettings').textContent = ram() + ' GiB Mac · ' + number(ctx) + ' tokens · ' + reserve() + ' GiB reserved · Q4_K_M Instruct';
  $('comparisonRows').replaceChildren(...rows.map(row => {
    const tr = document.createElement('tr');
    const title = document.createElement('th');
    title.scope = 'row';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'link';
    button.textContent = row.model.name;
    if (row.model.id === model.id) {
      button.setAttribute('aria-current', 'true');
      tr.className = 'chosen';
    }
    const available = contextsFor(row.model);
    const target = available.findLast(n => n <= ctx) ?? available[0];
    button.setAttribute('aria-label', 'Try ' + row.model.name + ' at ' + number(target) + ' tokens');
    button.onclick = () => {
      preset(row.model.id, target);
      $('model').focus();
      document.querySelector('.tool').scrollIntoView({ block: 'start' });
    };
    title.append(button);
    const gap = document.createElement('td');
    gap.className = row.headroom === null ? 'limit' : row.headroom < 0 ? 'over' : row.headroom < 512 ? 'close' : 'fits';
    gap.textContent = row.headroom === null ? 'Above limit' :
      mib(Math.abs(row.headroom)) + (row.headroom < 0 ? ' over' : ' left');
    const largest = document.createElement('td');
    largest.textContent = row.comfortableContext === null ? 'None' : label(row.comfortableContext);
    const cell = text => {
      const td = document.createElement('td');
      td.className = 'wide';
      td.textContent = text;
      return td;
    };
    const sample = estimate(row.model, ram(), Math.min(ctx,row.model.maxContext), reserve());
    tr.append(title, cell(mib(sample.weights)), cell(row.headroom === null ? '—' : mib(sample.cache)), gap, largest);
    return tr;
  }));
}

function render() {
  const ctx = contexts[+$('ctx').value];
  const x = estimate(model, ram(), ctx, reserve());
  const gap = x.headroom;
  const state = gap < 0 ? 'over' : gap < 512 ? 'close' : 'fits';
  const headline = margin(gap);
  $('copied').textContent = '';
  $('tokens').textContent = number(ctx) + ' tokens';
  $('ctx').setAttribute('aria-valuetext', $('tokens').textContent);
  $('verdict').textContent = headline;
  $('state').className = state;
  $('state').textContent = {over:'Over limit',close:'Tight fit',fits:'Within budget'}[state];
  $('summary').textContent = mib(x.total + x.reserve) + ' of ' + mib(ram()*1024) + ' including your reserve';
  draw(x);
  showModels(ctx);
  const lower = contexts.findLast(n => n < ctx && estimate(model, ram(), n, reserve()).headroom >= 512);
  $('try').hidden = true;
  if (state === 'fits') {
    $('suggestion').textContent = 'This estimate assumes a full FP16 cache. Allow more space for other apps if you usually keep them open.';
  } else if (lower) {
    const space = estimate(model, ram(), lower, reserve()).headroom;
    $('suggestion').textContent = 'At ' + number(lower) + ' tokens you’d have ' + mib(space) + ' left.';
    $('try').hidden = false;
    $('try').textContent = 'Use ' + label(lower) + ' context';
    $('try').onclick = () => { setContext(lower); render(); $('ctx').focus(); };
  } else {
    $('suggestion').textContent = 'Even the shortest context leaves less than 512 MiB. Compare smaller models below.';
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
    note('Using the header from your local file.');
    setContext(target);
    render();
  } catch (error) {
    if (seq === generation) note(error.message + ' Still showing the previous selection.', true);
  }
};
async function copy(text, message) {
  clearTimeout(noticeTimer);
  const current = copyText;
  try {
    await navigator.clipboard.writeText(text);
    if (current === copyText) {
      $('copied').textContent = message;
      noticeTimer = setTimeout(() => { $('copied').textContent = ''; }, 2500);
    }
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
  if (['example','method','walkthrough','privacy'].includes(id)) {
    $(id).open = true;
    $(id).scrollIntoView();
  }
}
window.addEventListener('hashchange', showSection);
document.querySelector('a[href="#method"]').addEventListener('click', () => { $('method').open = true; });
showSection();
