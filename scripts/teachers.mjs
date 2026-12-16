// The page for teachers and its printable passport sheet (plain HTML that prints on one page).
export const teachersBody = `
    <style>
      .read h1 { margin: 24px 0 8px; } .read h2.big { font: 700 1.35rem/1.25 Georgia, serif; text-transform: none; letter-spacing: 0; color: var(--text); margin: 30px 0 6px; }
      .read > p, .read > ul, .read > ol { font-size: 1.05rem; line-height: 1.6; } .read li { margin: 6px 0; }
    </style>
    <article class="read">
    <h1>A five-minute geography warm-up for every school day</h1>
    <p>Put one mystery place on the board, let the class work it out from six clues, then take a quick look at what it's like there right now. It needs a projector and a web browser. There's nothing to install, no login, and it's free.</p>
    <div class="row"><a class="btn primary" style="text-decoration:none" href="/">Open today's place</a><a class="btn" style="text-decoration:none" href="/teachers/passport-sheet/">Print the passport sheet</a></div>

    <h2 class="big">How to run it</h2>
    <ol>
      <li><strong>Open the site and choose "Guess it".</strong> The first clue appears: the continent and about how many people live there.</li>
      <li><strong>Everyone writes down a guess.</strong> Paper or mini whiteboards work well, because nobody can wait for the quickest hand.</li>
      <li><strong>Choose "Another clue" and let them change their minds.</strong> Ask one student what the new clue ruled out.</li>
      <li><strong>Type in the class's best guess.</strong> If it's wrong, the next clue appears by itself.</li>
      <li><strong>Spend the last minute on the page.</strong> Find it on the map, see what time it is there, and say hello in a local language.</li>
    </ol>

    <section class="card"><h2>The six clues, in order</h2><dl>
      <dt>1</dt><dd>Continent and population</dd>
      <dt>2</dt><dd>Size and number of neighbors</dd>
      <dt>3</dt><dd>Official languages</dd>
      <dt>4</dt><dd>Currency and political status</dd>
      <dt>5</dt><dd>Outline, and the first letter of the capital</dd>
      <dt>6</dt><dd>Flag</dd>
    </dl></section>
    <p>To keep score, give 6 points for a right answer on the first clue, 5 on the second, and so on down to 1.</p>

    <h2 class="big">Questions to ask afterward</h2>
    <p>Pick one. They work for any place.</p>
    <ul>
      <li>Which clue helped most? Which one fooled us?</li>
      <li>What time is it there? What would someone our age be doing right now?</li>
      <li>Which neighbor do you know the most about? Which one have you never heard of?</li>
      <li>Why might people there speak these languages?</li>
      <li>Is it bigger or smaller than our state? Does it have more people or fewer?</li>
      <li>What would you want to ask someone who lives there?</li>
    </ul>

    <h2 class="big">Ways to change it</h2>
    <ul>
      <li><strong>Younger students:</strong> go straight to the outline and the flag, then find the place on a wall map or globe.</li>
      <li><strong>Older students:</strong> stop after the third clue. Each group defends one answer, with a reason.</li>
      <li><strong>A longer lesson:</strong> read the short history together, then compare the place with yesterday's.</li>
      <li><strong>Missed a day?</strong> Choose "Past days". Places you haven't opened yet can still be guessed.</li>
    </ul>

    <h2 class="big">The passport sheet</h2>
    <p>One printed page holds 20 places, about a month of school days. Students write the date, the place, how many clues it took and one thing they want to remember. <a href="/teachers/passport-sheet/">Open the sheet to print</a></p>

    <h2 class="big">Good to know before class</h2>
    <ul>
      <li><strong>Preview in a private window.</strong> The site remembers the places it has shown you. If you look at today's answer in the browser you use for class, it will skip the guessing. A private or incognito window leaves the game ready.</li>
      <li><strong>Look at the headlines first.</strong> Each page has a news section, closed until you open it. The headlines are collected automatically from real outlets and can be upsetting.</li>
      <li><strong>The place stays the same all morning.</strong> A new one appears at midnight UTC, which is 7 p.m. Eastern the evening before (8 p.m. in summer). You can check tomorrow's place the night before.</li>
      <li><strong>Some places are disputed, and some are territories.</strong> Each page gives the place's status in a few words. If someone asks why a place is on the list, see <a href="/how-many-countries/">how many countries there are</a>.</li>
      <li><strong>Privacy:</strong> students don't need accounts, and the site never asks for a name. The passport stays in the browser you use. The game's website uses Google Analytics to count visits; see the <a href="/privacy.html">privacy page</a>.</li>
      <li><strong>Where the facts come from:</strong> mostly Wikidata and Wikipedia, so treat them as a starting point. Spotting a number that differs from your atlas makes a good lesson too.</li>
    </ul>

    <h2 class="big">At home</h2>
    <p>It works just as well at the breakfast table or for homeschooling. There's also a free <a href="https://apps.apple.com/app/id6842185737">iPhone app</a> with the same daily place, for families who'd like it on a phone.</p>
    <p class="note">Feel free to print, copy and share this page and the passport sheet with other teachers. Ideas or corrections? The email address is on the <a href="/support.html">support page</a>.</p>
    </article>`;

const ROWS = 20;
export const sheetBody = `
    <style>
      .sheet { background: #fff; color: #111; border: 1px solid var(--line); border-radius: 8px; padding: 20px; margin: 12px 0 20px; overflow-x: auto; }
      .sheet h1 { font-size: 1.5rem; } .sheet .who { display: flex; gap: 24px; margin: 12px 0; font-size: .95rem; } .sheet .who span { flex: 1; border-bottom: 1px solid #111; padding-bottom: 2px; }
      .sheet table { width: 100%; min-width: 560px; border-collapse: collapse; } .sheet th, .sheet td { border: 1px solid #777; text-align: left; } .sheet th { font-size: .8rem; padding: 5px 6px; background: #f1efe9; } .sheet td { height: 34px; }
      .sheet .foot { font-size: .8rem; color: #444; margin: 8px 0 0; }
      @page { margin: 12mm; }
      @media print {
        :root { --bg: #fff; } body { background: #fff; } header.site, .noprint, #app > p { display: none !important; } #app { max-width: none; padding: 0; }
        .sheet { border: 0; padding: 0; margin: 0; overflow: visible; } .sheet table { min-width: 0; } .sheet td { height: 10.2mm; } .sheet th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      }
    </style>
    <div class="noprint"><p class="lede" style="margin-top:20px">One page, 20 places. It fits US Letter and A4.</p>
    <div class="row"><button class="btn primary" type="button" onclick="print()">Print this sheet</button><a class="btn" style="text-decoration:none" href="/teachers/">Back to the warm-up</a></div></div>
    <section class="sheet">
      <h1>My geography passport</h1>
      <div class="who"><span>Name:</span><span>Class:</span></div>
      <table><thead><tr><th style="width:13%">Date</th><th style="width:27%">Place</th><th style="width:20%">Capital</th><th style="width:9%">Clues</th><th>One thing to remember</th></tr></thead>
      <tbody>${'<tr><td></td><td></td><td></td><td></td><td></td></tr>'.repeat(ROWS)}</tbody></table>
      <p class="foot">A new place every day at dailygeographer.com</p>
    </section>`;
