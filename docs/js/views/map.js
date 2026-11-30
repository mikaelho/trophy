// The map: the campaign map for everyone, with labels in the style of the map's own town
// signs, each with a line to the exact place it names. The GM (GM mode) adds labels, moves
// the label or its place by dragging, and edits or removes the selected one. Positions are
// fractions of the map, so they hold at any zoom and screen size.
import { html, svg, nothing } from '../../vendor/lit-html/lit-html.js';
import { repeat } from '../../vendor/lit-html/directives/repeat.js';
import { attempt, editValue, toast } from '../ui.js';
import { compareIds } from '../model/rules.js';

export const MAP_IMAGE = 'img/map.webp';
const MAP_W = 2048, MAP_H = 1442;            // the image's size, for the line drawing
const VB_W = 1000, VB_H = 1000 * MAP_H / MAP_W;
const ZOOMS = [1, 1.5, 2, 3];
const ZOOM_KEY = 'trophy-map-zoom';
const LOCKED_TITLE = 'Someone is editing this';

// The end of a banner, like the map's town signs: a tab behind the face, set a little lower,
// with a fold line and its corner rolled up underneath. The tab stretches with the face (a
// label can have several lines); only the roll is drawn.
const bannerEnd = side => html`<span class="map-label-end ${side}" aria-hidden="true">
  <svg class="map-label-roll" viewBox="0 0 6 6"><path d="M1.2 0.2Q0.2 3.6 2.4 4.6Q4.4 5.4 4.8 3.6Q5 2.2 3.4 2.4Q2.4 2.6 2.8 3.6"/></svg>
</span>`;

let zoom = (() => { try { return ZOOMS.includes(Number(localStorage.getItem(ZOOM_KEY))) ? Number(localStorage.getItem(ZOOM_KEY)) : 1; } catch { return 1; } })();
let placing = false;    // GM: the next click on the map places a new label
let selected = null;    // GM: id of the label being edited
let drag = null;        // GM: {id, part: 'label'|'place', x, y, sx, sy, moved}

export function map(app) {
  const { data } = app, gm = app.isGm();
  if (!gm) { placing = false; selected = null; drag = null; }
  const labels = [...data.all('maplabel')].sort((a, b) => compareIds(a.id, b.id));
  if (selected && !labels.some(l => l.id === selected)) selected = null;
  const act = (op, args) => attempt(data.op(op, args)).finally(() => app.render());

  // Where a label and its place are drawn: a drag in progress overrides the stored position.
  const pos = l => {
    const p = { x: l.x, y: l.y, lx: l.lx, ly: l.ly };
    if (drag?.id === l.id) { if (drag.part === 'label') { p.lx = drag.x; p.ly = drag.y; } else { p.x = drag.x; p.y = drag.y; } }
    return p;
  };
  const fractionAt = (stage, e) => {
    const r = stage.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };

  const setZoom = z => { zoom = z; try { localStorage.setItem(ZOOM_KEY, String(z)); } catch { /* fine */ } app.render(); };

  const placeLabel = async e => {
    if (!placing) { if (selected && e.target.classList.contains('map-image')) { selected = null; app.render(); } return; }
    const { x, y } = fractionAt(e.currentTarget, e);
    placing = false;
    // The label goes a little up and to the side, towards the middle of the map.
    const lx = Math.min(0.95, Math.max(0.05, x + (x < 0.8 ? 0.07 : -0.07))), ly = Math.min(0.96, Math.max(0.04, y + (y > 0.12 ? -0.06 : 0.06)));
    const r = await act('map_label_add', { x, y, lx, ly });
    if (r) { selected = r.id; app.focus('.map-editor textarea'); app.render(); }
  };

  // Dragging a label or its place (GM). A press without moving selects the label.
  const startDrag = (l, part) => e => {
    if (!gm || placing || e.button > 0) return;
    e.preventDefault(); e.stopPropagation();
    const stage = e.currentTarget.closest('.map-stage'), p = pos(l);
    const at = part === 'label' ? { x: p.lx, y: p.ly } : { x: p.x, y: p.y };
    const start = fractionAt(stage, e);
    drag = { id: l.id, part, ...at, ox: at.x - start.x, oy: at.y - start.y, sx: e.clientX, sy: e.clientY, moved: false };
    const move = ev => {
      if (!drag) return;
      if (!drag.moved && Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 4) return;
      const f = fractionAt(stage, ev);
      drag.moved = true; drag.x = Math.min(1, Math.max(0, f.x + drag.ox)); drag.y = Math.min(1, Math.max(0, f.y + drag.oy));
      app.render();
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      const d = drag; drag = null;
      if (!d) return;
      if (!d.moved) { selected = d.id; app.render(); return; }
      act('map_label_move', d.part === 'label' ? { id: d.id, lx: d.x, ly: d.y } : { id: d.id, x: d.x, y: d.y });
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  };

  const lines = svg`<svg class="map-lines" viewBox="0 0 ${VB_W} ${VB_H}" preserveAspectRatio="none" aria-hidden="true">
    ${labels.map(l => { const p = pos(l); return svg`<line x1=${p.lx * VB_W} y1=${p.ly * VB_H} x2=${p.x * VB_W} y2=${p.y * VB_H}/>`; })}
  </svg>`;

  const label = l => {
    const p = pos(l), isSel = gm && selected === l.id;
    return html`
      <div class="map-place ${gm ? 'editable' : ''} ${isSel ? 'selected' : ''}" style="left:${p.x * 100}%;top:${p.y * 100}%"
        title=${gm ? 'Drag to move the place' : nothing} @pointerdown=${startDrag(l, 'place')}></div>
      <div class="map-label ${gm ? 'editable' : ''} ${isSel ? 'selected' : ''}" style="left:${p.lx * 100}%;top:${p.ly * 100}%"
        title=${gm ? 'Drag to move, click to edit' : nothing} @pointerdown=${startDrag(l, 'label')}>
        ${bannerEnd('left')}${bannerEnd('right')}<span class="map-label-face">${l.text || (gm ? html`<span class="map-label-empty">…</span>` : nothing)}</span></div>`;
  };

  // The selected label's editor (GM): its text, and removing it.
  const editor = () => {
    const l = labels.find(x => x.id === selected);
    if (!gm || !l) return nothing;
    const k = `maplabel:${l.id}:text`, locked = data.lockedByOther(k);
    const shown = data.queued('map_label_save', { id: l.id }, 'text') ?? l.text;
    return html`<div class="map-editor">
      <span class="field-label">Label</span>
      <textarea class="textarea ${locked ? 'locked-field' : ''}" data-edit rows="2" placeholder="Name of the place (Enter for a new line)"
        maxlength="200" .value=${editValue(shown)} ?disabled=${locked} title=${locked ? LOCKED_TITLE : nothing}
        @focus=${() => data.lock(k)}
        @blur=${e => {
          if (e.target.value.trim() === String(shown).trim()) { data.unlock(k); e.target.value = e.target.defaultValue; return; }
          data.edit('map_label_save', { id: l.id, text: e.target.value }, k);
        }}></textarea>
      <span class="hint">${navigator.platform?.startsWith('Mac') || /iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl'}+Enter saves</span>
      <button class="btn btn-ghost btn-sm" title="Remove this label" @click=${() => { selected = null; act('map_label_remove', { id: l.id }); }}>Remove</button>
      <button class="btn btn-ghost btn-sm" title="Done" @click=${() => { selected = null; app.render(); }}>Done</button>
    </div>`;
  };

  return html`<div class="page-head map-head">
      <h1>Map</h1>
      <div class="map-tools">
        ${gm ? html`<button class="btn ${placing ? 'btn-ghost' : 'btn-primary'} btn-sm"
          @click=${() => { placing = !placing; selected = null; app.render(); if (placing) toast('Click the exact place on the map.'); }}>
          ${placing ? 'Cancel' : '+ Label'}</button>` : nothing}
        <div class="map-zoom" role="group" aria-label="Zoom">
          <button class="btn btn-ghost btn-sm" title="Zoom out" ?disabled=${zoom === ZOOMS[0]}
            @click=${() => setZoom(ZOOMS[Math.max(0, ZOOMS.indexOf(zoom) - 1)])}>&minus;</button>
          <span class="map-zoom-value">${Math.round(zoom * 100)}%</span>
          <button class="btn btn-ghost btn-sm" title="Zoom in" ?disabled=${zoom === ZOOMS.at(-1)}
            @click=${() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + 1)])}>+</button>
        </div>
      </div>
    </div>
    ${editor()}
    <div class="map-scroll">
      <div class="map-stage ${placing ? 'placing' : ''} ${drag ? 'dragging' : ''}" style="width:${zoom * 100}%" @click=${placeLabel}>
        <img class="map-image" src=${MAP_IMAGE} width=${MAP_W} height=${MAP_H} alt="Map of the lands around the Blossoming Sea" draggable="false" />
        ${lines}
        ${repeat(labels, l => l.id, label)}
      </div>
    </div>`;
}
