import { test, expect } from '@playwright/test';
import pdfLib from 'pdf-lib';
import { addPdf, choose, closeEditor, closePanel, dropFiles, exportFile, makePdfBytes, openApp, openPanel } from './helpers.mjs';

// What people are told before something is lost or not as safe as it looks: changes that were not
// downloaded, a password, a digital signature, and what was cut off a page.
const { PDFDocument, PDFName, PDFRawStream, PDFString, StandardFonts } = pdfLib;

// ---------- closing the window ----------
// Would the browser ask before leaving?
const asks = page => page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; });

test('closing asks first while there are changes that were not downloaded', async ({ page }) => {
  await openApp(page);
  expect(await asks(page)).toBe(false);
  await addPdf(page, { pages: 2 });
  expect(await asks(page)).toBe(false);
  await page.locator('.page').first().click();
  await page.keyboard.press('Delete');
  expect(await asks(page)).toBe(true);
  // The real thing: someone closes the window, and decides to stay.
  const [question] = await Promise.all([page.waitForEvent('dialog'), page.close({ runBeforeUnload: true })]);
  expect(question.type()).toBe('beforeunload');
  await question.dismiss();
  await expect(page.locator('.page')).toHaveCount(1);
  await exportFile(page);
  expect(await asks(page)).toBe(false);
  const closed = page.waitForEvent('close');
  await page.close({ runBeforeUnload: true });
  await closed;
});

test('files put together, their order, and text that is being typed count as well; reading does not', async ({ page }) => {
  await openApp(page);
  await dropFiles(page, [{ name: 'a.pdf', bytes: await makePdfBytes({ pages: 1 }) }, { name: 'b.pdf', bytes: await makePdfBytes({ pages: 1 }) }]);
  await expect(page.locator('.page')).toHaveCount(2);
  expect(await asks(page)).toBe(true);
  // Two files opened to be read one after the other.
  await page.locator('#modes [data-view="view"]').click();
  await expect(page.locator('.vw-page')).toHaveCount(2);
  expect(await asks(page)).toBe(false);
  await expect(page.locator('#vwSave')).toBeHidden();
  await page.locator('#modes [data-view="edit"]').click();
  await page.locator('.file-down').first().click();
  await page.locator('#modes [data-view="view"]').click();
  await expect(page.locator('.vw-page')).toHaveCount(2);
  expect(await asks(page)).toBe(true);
  await expect(page.locator('#vwSave')).toBeVisible();
  await page.locator('#modes [data-view="edit"]').click();
  await exportFile(page);
  expect(await asks(page)).toBe(false);
  // Typing on the page: not part of the document yet, but it would be lost.
  await page.locator('#modes [data-view="view"]').click();
  await page.locator('#vwNotes').click();
  await page.locator('.note-tools [data-tool="text"]').click();
  await page.locator('.vw-page').first().click({ position: { x: 80, y: 80 } });
  await expect(page.locator('.note-typing textarea')).toBeFocused();
  expect(await asks(page)).toBe(false);
  await page.keyboard.type('hello');
  expect(await asks(page)).toBe(true);
});

// ---------- a digital signature ----------
async function makeSigned({ signed = true } = {}) {
  const doc = await PDFDocument.create(), ctx = doc.context, page = doc.addPage([595, 842]);
  page.drawText('Contract', { x: 72, y: 760, size: 18, font: await doc.embedFont(StandardFonts.Helvetica) });
  const field = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Sig', T: PDFString.of('Signature1'), Rect: [72, 600, 320, 680], F: 4, P: page.ref,
    ...(signed ? { V: ctx.register(ctx.obj({ Type: 'Sig', Filter: 'Adobe.PPKLite', SubFilter: 'adbe.pkcs7.detached', ByteRange: [0, 10, 20, 30], Contents: PDFString.of('0') })) } : {}) }));
  page.node.set(PDFName.of('Annots'), ctx.obj([field]));
  // Below a parent, as some programs write it.
  const parent = ctx.register(ctx.obj({ T: PDFString.of('form'), Kids: [field] }));
  doc.catalog.set(PDFName.of('AcroForm'), ctx.obj({ Fields: [parent], SigFlags: signed ? 3 : 1 }));
  return Array.from(await doc.save());
}

test('a file with a digital signature: said on opening, in 輸出 and after the download', async ({ page }) => {
  await openApp(page);
  await dropFiles(page, [{ name: '合約.pdf', bytes: await makeSigned() }]);
  await expect(page.locator('#statusText')).toHaveText('已加入 1 個檔案；「合約.pdf」有數位簽章，在這裡修改後下載，簽章會失效');
  await openPanel(page, 'out');
  await expect(page.locator('#outNotes')).toContainText('原檔有數位簽章。下載的檔案裡，簽章會失效');
  // Pictures have no signature to begin with.
  await choose(page, 'fmt', 'image');
  await expect(page.locator('#outNotes')).toBeEmpty();
  await choose(page, 'fmt', 'pdf');
  await expect(page.locator('#outNotes')).toContainText('需要有效的簽章時，請用原檔');
  await closePanel(page);
  await exportFile(page);
  await expect(page.locator('#statusText')).toContainText('原檔的數位簽章在這個檔案裡已經失效');
});

test('an empty signature field is only a place to sign', async ({ page }) => {
  await openApp(page);
  await dropFiles(page, [{ name: 'empty.pdf', bytes: await makeSigned({ signed: false }) }]);
  await expect(page.locator('#statusText')).toHaveText('已加入 1 個檔案');
  await openPanel(page, 'out');
  await expect(page.locator('#outNotes')).toBeEmpty();
});

// ---------- what was cut off ----------
// A page with something at its left edge: words, a link, a note and a field that is filled in.
async function makeEdge() {
  const doc = await PDFDocument.create(), ctx = doc.context, page = doc.addPage([600, 800]), font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('EDGEWORDS', { x: 4, y: 400, size: 6, font });
  page.drawText('middle', { x: 280, y: 400, size: 14, font });
  const annot = extra => ctx.register(ctx.obj({ Type: 'Annot', F: 4, P: page.ref, ...extra }));
  const field = annot({ Subtype: 'Widget', FT: 'Tx', T: PDFString.of('EDGEFIELD'), V: PDFString.of('EDGEVALUE'), DA: PDFString.of('/Helv 8 Tf 0 g'), Rect: [4, 300, 40, 312] });
  page.node.set(PDFName.of('Annots'), ctx.obj([
    annot({ Subtype: 'Link', Rect: [4, 200, 40, 212], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.com/EDGELINK') } }),
    annot({ Subtype: 'Text', Rect: [4, 100, 24, 120], Contents: PDFString.of('EDGENOTE') }),
    field
  ]));
  doc.catalog.set(PDFName.of('AcroForm'), ctx.obj({ Fields: [field], DR: { Font: { Helv: font.ref } }, DA: PDFString.of('/Helv 8 Tf 0 g') }));
  return Array.from(await doc.save());
}
// Which of these can still be read somewhere in a file: words that are drawn (written as hex here) and strings.
const LEFT = ['EDGEWORDS', 'EDGEVALUE', 'EDGELINK', 'EDGENOTE'];
async function stillThere(bytes) {
  const doc = await PDFDocument.load(bytes), out = [];
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    out.push(o.toString());
    if (o instanceof PDFRawStream) try { out.push(Buffer.from(pdfLib.decodePDFRawStream(o).decode()).toString('latin1')); } catch { /* a picture */ }
  }
  const raw = out.join('\n'), all = raw + raw.replace(/<([0-9A-Fa-f]+)>/g, (_, hex) => Buffer.from(hex, 'hex').toString('latin1'));
  return LEFT.filter(word => all.includes(word));
}

for (const [what, add] of [
  ['裁切', async page => { await expect(page.locator('dialog.editor')).toContainText('裁掉的部分只是看不到，內容還在檔案裡'); await page.locator('[data-all="20"]').click(); }],
  ['頁面尺寸, filling the paper', async page => {
    const note = page.locator('dialog.editor .hint-warn');
    await expect(note).toHaveCount(0);
    await choose(page, 'mode', 'cover');
    await expect(note).toContainText('內容還在檔案裡');
  }]
]) {
  test(`what ${what} cuts off is still in the file, and is gone with a smaller file size`, async ({ page }) => {
    await openApp(page);
    const wide = what !== '裁切';
    await dropFiles(page, [{ name: 'edge.pdf', bytes: await makeEdge() }]);
    await expect(page.locator('.page')).toHaveCount(1);
    await openPanel(page, 'ops');
    await page.locator('#addOp').click();
    await page.locator(`#opMenu [data-add="${wide ? 'size' : 'crop'}"]`).click();
    await add(page);
    await closeEditor(page);
    await closePanel(page);
    await openPanel(page, 'out');
    await expect(page.locator('#outNotes')).toContainText('裁掉的內容還在檔案裡。要真的去掉，請把「檔案大小」改成「平衡」或「最小」');
    await closePanel(page);
    expect(await stillThere((await exportFile(page)).bytes)).toContain('EDGEWORDS');
    for (const size of ['mid', 'min']) {
      await openPanel(page, 'out');
      await choose(page, 'size', size);
      await expect(page.locator('#outNotes')).toBeEmpty();
      await closePanel(page);
      const left = await stillThere((await exportFile(page)).bytes);
      // Filling A4 takes 6 mm off each side; the link and the notes are still partly on the page then.
      expect(wide ? left.filter(word => word === 'EDGEWORDS') : left, size).toEqual([]);
      // A page of text gets larger as a picture, but the original quality would bring back what was cut off.
      await expect(page.locator('#statusText')).toContainText('檔案沒有變小，但裁掉的內容已經去掉了');
    }
    await openPanel(page, 'out');
    await choose(page, 'fmt', 'split');
    await expect(page.locator('#outNotes')).toContainText('請先用「平衡」或「最小」輸出成一個 PDF');
  });
}
