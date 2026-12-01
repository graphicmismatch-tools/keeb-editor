// Drives the editor like a person would and asserts what the layout ends up as (via the JSON pane).
export default async function (page) {
  const key = (label) => page.locator(`.kb .key[aria-label="${label}"]`).first();
  const json = async () => { await page.click('header button[data-help-title="JSON"]'); const t = await page.inputValue('.json textarea', { timeout: 5000 }); await page.click('header button[data-help-title="JSON"]'); return JSON.parse(t); };
  // A row's letters, whether its keys are written as a string ("qwertyuiop") or as key objects.
  const rowText = (row) => typeof row === 'string' ? row : (row.keys ?? []).map(k => typeof k === 'string' ? k : (k.tap?.text ?? '')).join('');
  const check = (cond, msg) => { if (!cond) throw new Error('FAILED: ' + msg); console.log('ok: ' + msg); };

  // Fresh start (the draft may hold an earlier session).
  await page.selectOption('select[aria-label="Start from a built-in layout"]', 'qwerty');
  await key('q').click();
  check(await page.inputValue('.fields label:has-text("Tap") input') === 'q', 'selecting q shows its tap');

  // Palette: Editing → Copy onto q.
  await page.click('.tabs .tab:has-text("Editing")');
  await page.click('.codes .code[data-action="@copy"]');
  let l = await json();
  check(l.layers[0].rows[0].keys?.[0]?.tap?.util === 'Copy' || JSON.stringify(l.layers[0].rows[0]).includes('"util":"Copy"'), 'palette assigned @copy to the first key');

  // Undo restores q.
  await page.click('button[aria-label="Undo"]');
  l = await json();
  check(rowText(l.layers[0].rows[0]) === 'qwertyuiop', 'undo restored the row');

  // Drag w onto the right half of p.
  const from = await key('w').boundingBox(), to = await key('p').boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2, { steps: 5 });
  await page.mouse.move(to.x + to.width * 0.8, to.y + to.height / 2, { steps: 20 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  l = await json();
  const row0 = rowText(l.layers[0].rows[0]);
  check(row0 === 'qertyuiopw', 'drag moved w after p: ' + row0);

  // Key look and gestures: layout margin, a key's label size, circle and long flick land in the JSON.
  await page.click('summary:has(h2:text("Key look"))'); // folded until the layout sets one
  await page.fill('section:has(h2:text("Key look")) label:has-text("Margin") input', '5');
  await page.press('section:has(h2:text("Key look")) label:has-text("Margin") input', 'Tab');
  await key('e').click();
  await page.click('aside.right details summary:has-text("Look")'); // folded until the key has a look of its own
  await page.click('details summary:has-text("Gestures")');
  await page.fill('details:has(summary:text("Look")) .three label:has-text("Label") input', '1.5');
  await page.press('details:has(summary:text("Look")) .three label:has-text("Label") input', 'Tab');
  await page.fill('label:has-text("Circle") input', 'E');
  await page.press('label:has-text("Circle") input', 'Tab');
  await page.fill('label:has-text("Long flick") input', 'N=3');
  await page.press('label:has-text("Long flick") input', 'Tab');
  l = await json();
  const e = l.layers[0].rows[0].keys.find(k => k.tap?.text === 'e');
  check(l.keyMargin === 5, 'layout margin saved: ' + l.keyMargin);
  check(e?.labelScale?.label === 1.5 && e?.circle?.text === 'E' && e?.longFlick?.N?.text === '3', 'key label size, circle and long flick saved: ' + JSON.stringify(e).slice(0, 120));

  // Test typing: h e l l o through the real KeyboardState, with suggestions.
  await page.click('header button[data-help-title="Test typing"]');
  for (const c of 'hello') await key(c).click();
  const typed = await page.textContent('.tester .typed');
  check(typed.includes('hello'), 'test typing shows "hello": ' + typed);
  const sugg = await page.textContent('.tester .suggest');
  check(sugg.length > 0, 'suggestions appear: ' + sugg);

  // Resize: drag the selected key's right-edge handle 1.5 keys to the right; one undo puts it back.
  await page.click('header button[data-help-title="Test typing"]'); // back to editing
  await key('z').click();
  const zBox = await key('z').boundingBox(), handle = await page.locator('.key.sel .resize').boundingBox();
  const hx = handle.x + handle.width / 2, hy = handle.y + handle.height / 2;
  await page.mouse.move(hx, hy);
  await page.mouse.down();
  await page.mouse.move(hx + 10, hy, { steps: 3 });
  await page.mouse.move(hx + zBox.width * 1.5, hy, { steps: 20 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const zWidth = async () => (await json()).layers[0].rows[2].keys.find(k => k.tap?.text === 'z')?.width ?? 1;
  check(await zWidth() === 2.5, 'resize handle made z 2.5 wide: ' + await zWidth());
  await page.click('button[aria-label="Undo"]');
  check(await zWidth() === 1, 'one undo restored z');

  // Chords: typed as text, saved into the JSON; a built-in chord layout shows its chords.
  await page.fill('label:has-text("Chords") textarea', 'q w = @enter\na s = x');
  await page.press('label:has-text("Chords") textarea', 'Tab');
  l = await json();
  check(l.chords?.length === 2 && l.chords[0].keys.join() === 'q,w' && l.chords[0].action.type === 'enter', 'chords saved: ' + JSON.stringify(l.chords));
  await page.selectOption('select[aria-label="Start from a built-in layout"]', 'braille');
  const braille = await page.inputValue('label:has-text("Chords") textarea');
  check(braille.split('\n').includes('d1 d2 = b'), 'braille shows its chords');

  // Changes from the base, a shift override, and saving as an override.
  await page.selectOption('select[aria-label="Start from a built-in layout"]', 'qwerty');
  check((await page.textContent('section:has(h2:text("Changes from qwerty"))')).includes('Nothing yet'), 'a fresh qwerty has no changes');
  await page.fill('label:has-text("Shift overrides") textarea', ',=;');
  await page.press('label:has-text("Shift overrides") textarea', 'Tab');
  l = await json();
  check(l.shifted?.[','] === ';', 'shift override saved: ' + JSON.stringify(l.shifted));
  check((await page.textContent('section:has(h2:text("Changes from qwerty"))')).includes('Shift overrides: ,'), 'changes list the override');
  check(await page.locator('button:has-text("As override of qwerty")').count() === 1, 'override download offered');

  // QR codes: drawn for the phone, as an override of qwerty (one code).
  await page.click('header button[data-help-title="QR codes"]');
  await page.waitForSelector('.codes-grid figure svg', { timeout: 10000 });
  const qrCount = await page.locator('.codes-grid figure').count();
  check(qrCount >= 1 && (await page.textContent('.qr')).includes('override of qwerty'), `QR codes shown: ${qrCount}`);
  await page.locator('.qr').screenshot({ path: 'editor-qr.png' });
  await page.click('header button[data-help-title="QR codes"]');

  // A keyboard-layout-editor.com file opens as a layout.
  await page.setInputFiles('input[type=file]', { name: 'kle.txt', mimeType: 'text/plain', buffer: Buffer.from('["!\\n1","Q",{w:2},"Backspace"],\n[{w:6},""]') });
  await page.waitForTimeout(500);
  l = await json();
  check(l.layers[0].rows.length === 2 && l.shifted?.['1'] === '!', 'KLE import: ' + JSON.stringify(l.layers[0].rows).slice(0, 80));

  // Help: holding a control shows what it does; a quick click doesn't.
  await page.selectOption('select[aria-label="Start from a built-in layout"]', 'qwerty');
  await key('q').click();
  const tapLabel = page.locator('label[data-help-title="Tap"]');
  const box = await tapLabel.boundingBox();
  await page.mouse.move(box.x + 10, box.y + 6);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  const bubble = page.locator('.help-bubble');
  check(await bubble.isVisible() && (await bubble.textContent()).includes('What the key does when tapped'), 'holding Tap explains it: ' + (await bubble.textContent()).slice(0, 60));
  await page.keyboard.press('Escape');
  check(!(await bubble.isVisible()), 'Esc closes the help');
  check(await page.locator('label[data-help-title="Tap"]').count() === 1, 'and keeps the key selected');
  const helpless = await page.locator('button, label, select, summary').evaluateAll(els => els.filter(e => e.offsetParent && !e.closest('[data-help]') && !e.closest('.codes') && !e.closest('.tabs') && !e.closest('.layers')).map(e => e.textContent.trim().slice(0, 30)));
  check(helpless.length <= 4, 'nearly every control has help; without: ' + JSON.stringify(helpless));
  check(await page.locator('.codes .code[data-help]').count() >= 10, 'palette actions explain themselves');

  // Clicking into a field makes the palette fill it: flick N gets "@copy".
  await page.click('details summary:has-text("Gestures")');
  await page.click('input[aria-label="Flick N"]');
  check((await page.textContent('.palette .hint-line')).includes('flick n'), 'focusing a flick field targets it');
  await page.click('.tabs .tab:has-text("Editing")');
  await page.click('.codes .code[data-action="@copy"]');
  check(await page.inputValue('input[aria-label="Flick N"]') === '@copy', 'the palette filled the focused flick');

  // Keyboard: arrows move between keys, Delete removes one, Ctrl+Z puts it back.
  await key('q').click();
  await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await key('q').click();
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('ArrowRight');
  check(await page.inputValue('.fields label:has-text("Tap") input') === 'w', 'right arrow selects w');
  await page.keyboard.press('ArrowDown');
  const below = await page.inputValue('.fields label:has-text("Tap") input');
  check(below === 's' || below === 'a', 'down arrow selects the key below: ' + below);
  await page.keyboard.press('Delete');
  l = await json();
  check(!rowText(l.layers[0].rows[1]).includes(below), 'Delete removed ' + below + ': ' + rowText(l.layers[0].rows[1]));
  await page.keyboard.press('Control+z');
  l = await json();
  check(rowText(l.layers[0].rows[1]).includes(below), 'Ctrl+Z put it back');
}
