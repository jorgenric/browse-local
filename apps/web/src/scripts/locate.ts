// Neighborhood from address (decision 0022): when someone finishes typing a storefront address, look it up once and
// pre-select the neighborhood it falls in, unless they chose one themselves. The note under the field says what
// happened; its wording comes from data attributes so it stays in the message files.
for (const form of document.querySelectorAll<HTMLFormElement>('form[data-locate]')) {
  const address = form.querySelector<HTMLInputElement>('[data-locate-address]');
  const select = form.querySelector<HTMLSelectElement>('[data-locate-hood]');
  const note = form.querySelector<HTMLElement>('[data-locate-note]');
  if (!address || !select || !note) continue;
  let chosenByHand = select.value !== '';
  let lastLooked = '';
  select.addEventListener('change', () => (chosenByHand = true));
  const storefront = () => {
    const p = form.querySelector<HTMLInputElement>('input[name=presence]:checked');
    return !p || p.value === 'storefront';
  };
  address.addEventListener('change', async () => {
    const value = address.value.trim();
    if (!storefront() || value.length < 4 || value === lastLooked) return;
    lastLooked = value;
    try {
      const res = await fetch(`/api/locate?address=${encodeURIComponent(value)}`);
      const r = (await res.json()) as {
        found: boolean;
        available: boolean;
        neighborhood?: { id: string; name: string } | null;
      };
      if (!r.available) return;
      const say = (key: string, name = '') => (note.textContent = (note.dataset[key] ?? '').replace('{name}', name));
      if (!r.found) say('notFound');
      else if (!r.neighborhood) say('outside');
      else if (chosenByHand && select.value !== r.neighborhood.id) say('disagree', r.neighborhood.name);
      else {
        select.value = r.neighborhood.id;
        say('found', r.neighborhood.name);
      }
    } catch {
      // No lookup, no harm: the list still works.
    }
  });
}
