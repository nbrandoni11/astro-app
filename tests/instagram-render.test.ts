import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import sharp from 'sharp';
import { GET } from '../src/app/api/generate-daily-images/route';

test('renders seven JPEG plates with the original dimensions and caption', async () => {
  process.env.CRON_SECRET = 'local-test-only';
  const originalFetch = globalThis.fetch;
  const sample = { sinopsis:'Una frase para hoy.', general:'Un día para reflexionar.', amor:'Tiempo para conversar.', trabajo_dinero:'Organizá tus proyectos.', bienestar:'Descansá cuando lo necesites.', consejo:'Tomate tu tiempo.', caption:'Caption de ejemplo.' };
  globalThis.fetch = async () => Response.json({date:'2026-12-06',horoscope:sample});
  try {
    const response = await GET(new Request('http://127.0.0.1/api/generate-daily-images?type=all', {headers:{authorization:'Bearer local-test-only'}}));
    assert.equal(response.status, 200);
    const zip = await JSZip.loadAsync(await response.arrayBuffer());
    const names = Object.keys(zip.files).filter(name=>name.endsWith('.jpg'));
    assert.equal(names.length, 7);
    for (const name of names) {
      const image = await zip.file(name)!.async('nodebuffer');
      const metadata = await sharp(image).metadata();
      assert.equal(metadata.format, 'jpeg');
      assert.equal(metadata.width, 1080);
      assert.equal(metadata.height, 1350);
    }
    assert.equal(await zip.file('caption.txt')!.async('string'),sample.caption);
  } finally { globalThis.fetch = originalFetch; }
});
