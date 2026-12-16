// The page "How many countries are there?", built from countries.json so its counts always match the list.
const OBSERVER = /^UN observer state/, PARTIAL = /^Partially recogni[sz]ed state/;

export function countPlaces(countries) {
  const un = countries.filter((c) => c.status === 'UN member state');
  const observers = countries.filter((c) => OBSERVER.test(c.status));
  const partial = countries.filter((c) => PARTIAL.test(c.status));
  const territories = countries.filter((c) => ![...un, ...observers, ...partial].includes(c));
  return { un, observers, partial, territories };
}

export function howManyBody(countries, { esc, slugs }) {
  const { un, observers, partial, territories } = countPlaces(countries), total = countries.length;
  // The prose below names these places, so stop if the list ever changes shape and it needs a fresh look.
  const codes = (l) => l.map((c) => c.code).sort().join();
  if (un.length !== 193 || codes(observers) !== 'PS,VA' || codes(partial) !== 'TW,XK' || total !== 243) throw new Error('countries.json changed: review the text in scripts/how-many-countries.mjs');
  const byName = (a, b) => a.name.localeCompare(b.name, 'en');
  const item = (c, note) => `<li>${slugs.has(c.code) ? `<a href="/places/${slugs.get(c.code)}/">${esc(c.name)}</a>` : esc(c.name)}${note ? ` <span class="note">· ${esc(c.status)}</span>` : ''}</li>`;
  const list = (l, note) => `<ul class="names${note ? '' : ' cols'}">${[...l].sort(byName).map((c) => item(c, note)).join('')}</ul>`;
  const panel = (title, l, note) => `<section class="panel"><details><summary><h2>${title}</h2></summary><div class="body">${list(l, note)}</div></details></section>`;
  const a = (href, text) => `<a href="${href}">${text}</a>`;
  return `
    <style>
      .read h1 { margin: 24px 0 8px; } .read h2.big { font: 700 1.35rem/1.25 Georgia, serif; text-transform: none; letter-spacing: 0; color: var(--text); margin: 30px 0 6px; }
      .read > p, .read > ul { font-size: 1.05rem; line-height: 1.6; } .read dt { font: 700 1.5rem/1.2 Georgia, serif; color: var(--accent); } .read dd { padding-top: 3px; }
      .read .names { margin: 0; padding-left: 20px; } .read .names li { margin: 3px 0; } .read .cols { columns: 2; } @media (min-width: 640px) { .read .cols { columns: 3; } }
      .read .panel { margin-top: 12px; }
    </style>
    <article class="read">
    <h1>How many countries are there?</h1>
    <p><strong>The usual answer is 195:</strong> the 193 members of the United Nations, plus its two observer states, Vatican City and Palestine. But nobody keeps an official list of every country, so the number depends on what you're counting.</p>
    <section class="card"><h2>The numbers you'll see</h2><dl>
      <dt>193</dt><dd>Members of the United Nations</dd>
      <dt>195</dt><dd>Those, plus the UN's two observer states</dd>
      <dt>197</dt><dd>Those, plus Kosovo and Taiwan</dd>
      <dt>${total}</dt><dd>Every country and territory where people live: the list this site uses</dd>
      <dt>249</dt><dd>Entries in ISO 3166, the international list of country codes</dd>
    </dl></section>

    <h2 class="big">193: members of the United Nations</h2>
    <p>This is the firmest number, because joining takes a vote. The Security Council recommends a new member and the General Assembly decides. The newest is South Sudan, which joined on July 14, 2011. (${a('https://www.un.org/en/about-us/member-states', "The UN's list")})</p>

    <h2 class="big">195: add the two observer states</h2>
    <p>Vatican City (represented at the UN by the Holy See) and Palestine can take part in the General Assembly but can't vote on its resolutions. Most people who say "195 countries" mean these two plus the 193. (${a('https://en.wikipedia.org/wiki/United_Nations_General_Assembly_observers', 'More on observers')})</p>

    <h2 class="big">197: add Kosovo and Taiwan</h2>
    <p>Both have their own elected government and run their own affairs, but countries disagree about their status.</p>
    <ul>
      <li><strong>Kosovo</strong> declared independence in 2008. Serbia claims it. At least 110 UN members recognize it. (${a('https://en.wikipedia.org/wiki/International_recognition_of_Kosovo', 'Who recognizes Kosovo')})</li>
      <li><strong>Taiwan</strong> is claimed by the People's Republic of China. As of 2024, 11 UN members and the Holy See have formal relations with it, and many more deal with it unofficially. (${a('https://en.wikipedia.org/wiki/Foreign_relations_of_Taiwan', "Taiwan's foreign relations")})</li>
    </ul>
    <p>A few other places, such as Somaliland and Northern Cyprus, also run their own affairs with very little recognition. They aren't on the UN's list or the ISO list, so they aren't in the totals here.</p>

    <h2 class="big">249: the list of country codes</h2>
    <p>ISO 3166 is where two-letter codes like FR and JP come from. Websites and shipping forms often use it, which is why their "country" menus are so long. It includes territories such as Greenland, Puerto Rico and Hong Kong, and even Antarctica. Having a code doesn't make a place a country; the list is there so that computers and post offices agree on names. (${a('https://en.wikipedia.org/wiki/ISO_3166-1', 'About ISO 3166-1')})</p>

    <h2 class="big">${total}: everywhere people live</h2>
    <p>The Daily Geographer visits a different place each day, so we wanted a list of everywhere with its own people and its own story, whatever its politics. We start with the 249 codes and make two changes:</p>
    <ul>
      <li><strong>Take away seven with no permanent population:</strong> Antarctica, Bouvet Island, the British Indian Ocean Territory, the French Southern Territories, Heard Island and McDonald Islands, South Georgia and the South Sandwich Islands, and the United States Minor Outlying Islands. (The British Indian Ocean Territory did have a people of its own, the Chagossians, who were expelled.)</li>
      <li><strong>Add one:</strong> Kosovo, which has no official ISO code of its own.</li>
    </ul>
    <p>249 − 7 + 1 = ${total}. Being on our list isn't a view on whether a place is, or should be, a country. Each one is shown with its status, and we check the list every week.</p>

    <h2 class="big">What about sports?</h2>
    <p>FIFA has ${a('https://inside.fifa.com/associations', '211 member countries and territories')}, and the International Olympic Committee recognizes ${a('https://www.olympics.com/ioc/national-olympic-committees', '206 national committees')}. Both include some places that aren't independent countries, which is why Puerto Rico has its own Olympic team and the Faroe Islands have their own soccer team.</p>

    <h2 class="big">The full list of ${total}</h2>
    ${panel(`UN members (${un.length})`, un, false)}
    ${panel(`UN observer states (${observers.length})`, observers, true)}
    ${panel(`Partially recognized states (${partial.length})`, partial, true)}
    ${panel(`Territories and other places (${territories.length})`, territories, true)}

    <div class="row center"><a class="btn primary" style="text-decoration:none" href="/">Guess today's place</a></div>
    <p class="note">How many of the ${total} could you find on a map? The Daily Geographer brings you one each day, on this site and in the <a href="https://apps.apple.com/app/id6842185737">iPhone app</a>. Figures checked December 16, 2026.</p>
    </article>`;
}
