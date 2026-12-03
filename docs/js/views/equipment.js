// Odds and ends (was Equipment): the equipment tables, ported from templates/equipment.html and
// the equipment part of trophy/alive_hooks.py, and a Person of Interest. Rolls 2d6 on the
// Markdown tables in lists/. Like the Django app, each viewer's rolls are their own (not
// shared); they are kept for this browser tab.
import { html } from '../../vendor/lit-html/lit-html.js';
import { spin, plainDieSvg, toast } from '../ui.js';
import { loadTables, loadPersonTable, rollOn, tableResult } from '../lists.js';

const ROLLS_KEY = 'trophy-equipment-rolls';

let tables = null; // [{key, title, rows}]
let personTable = null;
let rolls = (() => { try { return JSON.parse(sessionStorage.getItem(ROLLS_KEY) || '{}'); } catch (_) { return {}; } })();

function load(app) {
  loadTables().then(list => { tables = list; app.render(); })
    .catch(() => { toast('Could not load the equipment tables.'); });
  loadPersonTable().then(t => { personTable = t; app.render(); })
    .catch(() => { toast('Could not load the Person of Interest table.'); });
}
const PERSON_PARTS = [['Name', 0], ['Appearance', 1], ['Manner', 2]];
const dice = (d1, d2, n) => html`<span class="die" ${spin(d1 ? `${d1}:${n}` : null)}>${plainDieSvg(d1)}</span>
  <span class="die" ${spin(d2 ? `${d2}:${n}` : null)}>${plainDieSvg(d2)}</span>`;

export function equipment(app) {
  if (!tables) load(app);
  const doRoll = t => {
    const { d1, d2, row } = rollOn(t);
    rolls = { ...rolls, [t.key]: { d1, d2, result: tableResult(row), n: (rolls[t.key]?.n || 0) + 1 } };
    try { sessionStorage.setItem(ROLLS_KEY, JSON.stringify(rolls)); } catch (_) {}
    app.render();
  };
  // A Person of Interest: three rolls on the table, one each for the name, appearance and manner.
  const rollPerson = () => {
    const parts = PERSON_PARTS.map(([, col]) => { const { d1, d2, row } = rollOn(personTable); return { d1, d2, text: row?.items[col] || '—' }; });
    rolls = { ...rolls, person: { parts, n: (rolls.person?.n || 0) + 1 } };
    try { sessionStorage.setItem(ROLLS_KEY, JSON.stringify(rolls)); } catch (_) {}
    app.render();
  };
  const person = rolls.person;
  return html`
    <div class="page narrow">
      <h1 class="page-title">Odds and ends</h1>
      <div class="eq-rows">
        ${!tables ? html`<div class="hint-text">Loading tables…</div>` : !tables.length
          ? html`<div class="hint-text">No equipment lists found.</div>`
          : tables.map(t => {
            const r = rolls[t.key];
            return html`<div class="eq-row">
              <button class="btn btn-sm btn-primary" @click=${() => doRoll(t)}>Roll</button>
              <span class="die" ${spin(r ? `${r.d1}:${r.n}` : null)}>${plainDieSvg(r?.d1)}</span>
              <span class="die" ${spin(r ? `${r.d2}:${r.n}` : null)}>${plainDieSvg(r?.d2)}</span>
              <div class="eq-text"><span class="eq-title">${t.title}</span>${r ? html`<span class="dim-text"> — </span><span>${r.result}</span>` : ''}</div>
            </div>`;
          })}
      </div>
      <h2 class="eq-heading">Person of Interest</h2>
      <div class="eq-rows poi">
        <div class="eq-row">
          <button class="btn btn-sm btn-primary" ?disabled=${!personTable} @click=${rollPerson}>Roll</button>
          <div class="eq-text dim-text">${person ? 'Three rolls: name, appearance, manner' : personTable ? 'Name, appearance and manner, each its own roll' : 'Loading…'}</div>
        </div>
        ${person ? PERSON_PARTS.map(([label], i) => html`<div class="eq-row poi-part">
          ${dice(person.parts[i].d1, person.parts[i].d2, person.n)}
          <div class="eq-text"><span class="eq-title">${label}</span><span class="dim-text"> — </span><span>${person.parts[i].text}</span></div>
        </div>`) : ''}
      </div>
    </div>`;
}
