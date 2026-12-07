// Renders the owner-built parts of a shop page from a builder draft. Used both for the live
// preview in the builder and for the published page (in the browser that built it).
// Every owner-entered value is escaped.
import { hoursToOsm, parseMoreItems, type Draft } from './builder-store';
import { publicFacts } from './accessibility';
import { channels } from './channels';
import { themeStyle, renderFreeform } from './shop-themes';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const list = (s: string) => s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const fmt = (t: string) => { const [h, m] = t.split(':').map(Number); const ap = h < 12 ? 'am' : 'pm'; const h12 = h % 12 || 12; return m ? `${h12}:${String(m).padStart(2, '0')}${ap}` : `${h12}${ap}`; };
const ago = (ms: number) => { const d = Math.floor((Date.now() - ms) / 864e5); return d < 1 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };

export interface Photos { storefront: string | null; owner: string | null; interior: Record<string, string>; shelf: Record<string, string>; logo?: string | null }
export interface Chip { label: string; color: string }

export function renderOwnerPage(d: Draft, p: Photos, chips: Record<string, Chip>, opts: { compact?: boolean } = {}) {
  const chip = chips[d.chips[0]] ?? { label: 'Shop', color: '#6b5b95' };
  const known = list(d.knownFor), unexpected = list(d.unexpected);
  const interior = d.interior.filter((i) => p.interior[i.id]);
  const shelf = d.shelf.filter((s) => p.shelf[s.id] || s.title);
  const hasHours = d.hours.some((h) => !h.closed && h.open && h.close);
  const visit: Array<[string, string]> = [
    ['Address', d.presence === 'studio' ? 'By appointment (neighborhood only)' : d.address],
    ['Phone', d.phone], ['Parking', d.parking], ['Transit', d.transit],
    ['Calls about stock', d.callsWelcome === 'yes' ? 'Yes, call to ask' : d.callsWelcome === 'no' ? 'Please visit instead' : ''],
  ].filter(([, v]) => v && v.trim()) as Array<[string, string]>;

  return `
  <div class="op op-themed ${opts.compact ? 'op-compact' : ''}" data-shop-theme="${esc(d.theme || 'classic')}" style="${themeStyle(d.theme)}">
    <div class="op-hero">
      <div class="op-front">${p.storefront ? `<img src="${p.storefront}" alt="Storefront of ${esc(d.name)}">` : `<div class="op-empty">Your storefront photo goes here</div>`}</div>
      <div>
        <p class="op-eyebrow" style="color:${chip.color}">${esc(d.chips.map((c) => chips[c]?.label).filter(Boolean).join(' · ') || 'Add what you carry')}</p>
        <div class="op-title">${p.logo ? `<img class="op-logo" src="${p.logo}" alt="${esc(d.name)} logo">` : ''}<h1 class="op-name">${esc(d.name || 'Your shop')}</h1></div>
        ${d.tagline ? `<p class="op-tagline">${esc(d.tagline)}</p>` : `<p class="op-placeholder">A one-line description of your shop</p>`}
        <p><span class="op-badge">Owner page${d.published ? ` · updated ${ago(d.updatedAt)}` : ' · draft'}</span>
          ${hasHours ? `<span class="open-status" data-hours="${esc(hoursToOsm(d.hours))}" hidden></span>` : ''}</p>
      </div>
    </div>

    ${shelf.length ? `
    <section>
      <h2>Featured items</h2>
      <p class="op-note">A sample of what's on the shelves lately. Not live stock: call to check.</p>
      <div class="op-shelf">${shelf.map((s) => `
        <figure>
          <div class="op-shelf-img">${p.shelf[s.id] ? `<img src="${p.shelf[s.id]}" alt="${esc(s.title)}" loading="lazy">` : ''}${s.tag ? `<b>${esc(s.tag)}</b>` : ''}</div>
          <figcaption><strong>${esc(s.title || 'Untitled item')}</strong>${s.caption ? `<span>${esc(s.caption)}</span>` : ''}<small>Added ${ago(s.addedAt)}</small></figcaption>
        </figure>`).join('')}</div>
    </section>` : ''}

    ${known.length || unexpected.length ? `
    <section class="op-carries">
      ${known.length ? `<div><h3>Known for</h3><ul>${known.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>` : ''}
      ${unexpected.length ? `<div><h3>You might not expect us to have</h3><ul class="alt">${unexpected.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>` : ''}
    </section>` : ''}

    ${(() => {
      const more = parseMoreItems(d.moreItems ?? '').items;
      if (!more.length) return '';
      const when = d.moreItemsUpdatedAt ? new Date(d.moreItemsUpdatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
      return `
    <details class="op-more">
      <summary>See ${more.length} more things they carry</summary>
      <ul>${more.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
      <p class="op-note">From the owner${when ? `, updated ${when}` : ''}. Not a stock list: call to check before you go.</p>
    </details>`;
    })()}

    ${visit.length || hasHours ? `
    <section class="op-visit">
      ${visit.length ? `<div><h2>How to visit</h2><dl>${visit.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>` : ''}
      ${hasHours ? `<div><h2>Hours</h2><table>${d.hours.map((h, i) => `<tr><th>${DAY_NAMES[i]}</th><td>${h.closed || !h.open || !h.close ? 'Closed' : `${fmt(h.open)}–${fmt(h.close)}`}</td></tr>`).join('')}</table></div>` : ''}
    </section>` : ''}

    ${(() => {
      const facts = d.a11y ? publicFacts(d.a11y) : [];
      if (!facts.length && !d.a11y?.notes) return '';
      return `
    <section class="op-a11y">
      <h2>Accessibility</h2>
      <p class="op-note">Described by the owner. Measurements are approximate; call ahead if something specific matters to you.</p>
      <div class="op-a11y-grid">${facts.map((f) => `<div><h3>${esc(f.group)}</h3><ul>${f.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}</div>
      ${d.a11y?.notes ? `<p>${esc(d.a11y.notes)}</p>` : ''}
    </section>`;
    })()}

    ${d.howStarted || d.comeBackFor || d.ownerLine || p.owner || interior.length ? `
    <section class="op-story">
      <div>
        <h2>Who we are</h2>
        ${d.howStarted ? `<p>${esc(d.howStarted)}</p>` : ''}
        ${d.comeBackFor ? `<p>${esc(d.comeBackFor)}</p>` : ''}
        ${d.ownerLine ? `<blockquote>“${esc(d.ownerLine)}”</blockquote>` : ''}
      </div>
      ${p.owner ? `<img class="op-owner" src="${p.owner}" alt="The owner of ${esc(d.name)}">` : ''}
    </section>` : ''}

    ${interior.length ? `
    <section>
      <h2>Inside</h2>
      <div class="op-interior">${interior.map((i) => `<figure><img src="${p.interior[i.id]}" alt="${esc(i.caption || 'Inside the shop')}" loading="lazy">${i.caption ? `<figcaption>${esc(i.caption)}</figcaption>` : ''}</figure>`).join('')}</div>
    </section>` : ''}

    ${d.freeform?.trim() ? `
    <section class="op-free">
      <h2>More from ${esc(d.name || 'the shop')}</h2>
      <div class="op-free-body">${renderFreeform(d.freeform)}</div>
    </section>` : ''}

    ${(() => {
      const links = channels({ website: d.website, links: d.links ?? [] });
      if (!links.length) return '';
      return `
    <section class="op-touch">
      <h2>Stay in touch with ${esc(d.name)}</h2>
      <p class="op-note">Hear about new arrivals and events where the shop posts them.</p>
      <ul>${links.map((c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.label)}${c.handle ? ` <span class="op-muted">${esc(c.handle)}</span>` : ''} ↗</a></li>`).join('')}</ul>
    </section>`;
    })()}
  </div>`;
}

// Shared styles for the owner page, injected once wherever it's rendered.
export const OWNER_PAGE_CSS = `
.op { display: grid; gap: 1.6rem; }
/* The owner's theme (shop-themes.ts) sets the color tokens and heading font on this wrapper. */
.op-themed { background: var(--bg); color: var(--ink); padding: clamp(.8rem, 3vw, 1.6rem); border-radius: var(--radius); }
.op-themed a { color: var(--accent); }
.op h2 { font-family: var(--op-heading, var(--serif)); font-size: 1.35rem; margin: 0 0 .5rem; }
.op h3 { font-family: var(--op-heading, var(--serif)); font-size: 1.05rem; margin: 0 0 .4rem; }
.op-title { display: flex; align-items: center; gap: .8rem; }
.op-logo { flex: 0 0 auto; width: 72px; height: 72px; object-fit: contain; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 4px; box-sizing: border-box; }
.op-free { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 1.1rem; }
.op-free-body { display: grid; gap: .6rem; }
.op-free-body p, .op-free-body ul, .op-free-body ol, .op-free-body h3 { margin: 0; }
.op-free-body ul, .op-free-body ol { padding-left: 1.2rem; display: grid; gap: .2rem; }
.op-hero { display: grid; gap: 1.2rem; align-items: end; }
@media (min-width: 760px) { .op:not(.op-compact) .op-hero { grid-template-columns: minmax(260px, 380px) 1fr; } }
.op-front img, .op-empty { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: var(--radius); }
.op-empty { display: grid; place-items: center; border: 2px dashed var(--line); color: var(--ink-2); font-size: .9rem; background: var(--surface-2); }
.op-eyebrow { text-transform: uppercase; letter-spacing: .08em; font-size: .75rem; font-weight: 700; margin: 0 0 .3rem; }
.op-name { font-family: var(--op-heading, var(--serif)); font-size: clamp(1.7rem, 5vw, 2.6rem); margin: 0 0 .3rem; }
.op-tagline { font-family: var(--serif); font-size: 1.15rem; margin: 0 0 .5rem; }
.op-placeholder { color: var(--ink-2); font-style: italic; margin: 0 0 .5rem; }
.op-badge { display: inline-block; font-size: .75rem; font-weight: 700; padding: .15rem .55rem; border-radius: 999px; background: var(--lit); color: #3b2f12; margin-right: .5rem; }
.op-story { display: grid; gap: 1rem; }
@media (min-width: 760px) { .op:not(.op-compact) .op-story { grid-template-columns: 1fr 260px; } }
.op-owner { width: 100%; max-width: 260px; aspect-ratio: 1; object-fit: cover; border-radius: 50%; }
.op blockquote { font-family: var(--serif); font-size: 1.1rem; border-left: 4px solid var(--accent); margin: .8rem 0; padding: .1rem 0 .1rem 1rem; }
.op-interior { display: grid; gap: .6rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 180px), 1fr)); }
.op-interior figure, .op-shelf figure { margin: 0; }
.op-interior img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 10px; display: block; }
.op-interior figcaption { font-size: .8rem; color: var(--ink-2); margin-top: .2rem; }
.op-note { color: var(--ink-2); font-size: .85rem; margin: 0 0 .6rem; }
.op-shelf { display: grid; gap: .7rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 150px), 1fr)); }
.op-shelf figure { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; }
.op-shelf-img { position: relative; aspect-ratio: 1; background: var(--surface-2); }
.op-shelf-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.op-shelf-img b { position: absolute; top: .45rem; left: .45rem; font-size: .7rem; background: var(--ink); color: var(--bg); padding: .15rem .45rem; border-radius: 999px; }
.op-shelf figcaption { display: grid; gap: .1rem; padding: .55rem .65rem .7rem; font-size: .88rem; }
.op-shelf figcaption span, .op-shelf figcaption small { color: var(--ink-2); }
.op-carries { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); }
.op-carries ul { display: flex; flex-wrap: wrap; gap: .4rem; list-style: none; padding: 0; margin: 0; }
.op-carries li { background: var(--surface-2); border-radius: 999px; padding: .25rem .7rem; font-size: .9rem; }
.op-carries ul.alt li { background: transparent; border: 1px dashed var(--line); }
.op-visit { display: grid; gap: 1.2rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); }
.op-visit dl { display: grid; grid-template-columns: max-content 1fr; gap: .3rem 1rem; margin: 0; }
.op-visit dt { font-weight: 700; } .op-visit dd { margin: 0; }
.op-visit th { text-align: left; font-weight: 600; padding: .15rem 1rem .15rem 0; }
.op-a11y { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 1.1rem; }
.op-a11y-grid { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); }
.op-a11y ul { margin: 0; padding-left: 1.1rem; display: grid; gap: .25rem; }
.op-a11y h3 { font-size: 1rem; }
.op-touch { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 1.1rem; }
.op-touch ul { list-style: none; padding: 0; margin: .4rem 0 0; display: flex; flex-wrap: wrap; gap: .5rem; }
.op-touch a { display: inline-flex; align-items: center; min-height: 44px; padding: .4rem 1rem; border-radius: 999px; border: 1px solid var(--line); text-decoration: none; font-weight: 600; }
.op-muted { color: var(--ink-2); font-weight: 400; }
.op-more { border: 1px solid var(--line); border-radius: var(--radius); padding: .7rem 1rem; background: var(--surface); }
.op-more summary { cursor: pointer; font-weight: 600; }
.op-more ul { columns: 14rem auto; column-gap: 1.5rem; margin: .7rem 0 .4rem; padding-left: 1.1rem; }
.op-more li { break-inside: avoid; margin-bottom: .2rem; }
`;
