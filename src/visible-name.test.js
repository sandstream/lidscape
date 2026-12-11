import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { en } from './lang/en.js'
import { sv } from './lang/sv.js'

// The app is called Glugg. The bundle, the files and the stored settings keep the
// name lidscape, so that updates and saved choices keep working. Text that people
// read must say Glugg. The only exception is the file name of the wallpaper app,
// which the restore help tells people to type.
const allowed = /Lidscape Wallpaper\.app/g

function visible(text) {
  return text.replace(allowed, '')
}

test('the interface texts use the name Glugg', () => {
  for (const [lang, strings] of [['en', en.strings], ['sv', sv.strings]]) {
    for (const [key, value] of Object.entries(strings)) {
      assert.ok(!/lidscape/i.test(visible(value)), `${lang}.${key}: ${value}`)
    }
  }
})

test('titles, loading texts and the Mac bundle names use the name Glugg', () => {
  const root = new URL('../', import.meta.url)
  const read = (path) => readFileSync(new URL(path, root), 'utf8')
  assert.match(read('index.html'), /<title>Glugg<\/title>/)
  assert.match(read('screensaver/index.html'), /<title>Glugg Screen Saver<\/title>/)
  assert.match(read('src/main.js'), /document\.title = `Glugg \$\{cityName\}`/)
  assert.ok(!/Lidscape/.test(read('src/boot.js').match(/\{ error: [^}]+\}/g).join(' ')))
  assert.match(read('screensaver/Info.plist'), /<key>CFBundleName<\/key><string>Glugg<\/string>/)
  const conf = JSON.parse(read('app/src-tauri/tauri.conf.json'))
  assert.equal(conf.app.windows[0].title, 'Glugg')
  // The file stays Lidscape.app, so a new version replaces the old one.
  assert.equal(conf.productName, 'Lidscape')
  for (const lang of ['en', 'sv']) {
    const strings = read(`app/src-tauri/locales/${lang}.lproj/InfoPlist.strings`)
    assert.match(strings, /"CFBundleDisplayName" = "Glugg";/, lang)
    assert.match(strings, /"CFBundleName" = "Glugg";/, lang)
    assert.ok(!/Lidscape/.test(strings), lang)
  }
  const plist = read('app/src-tauri/Info.plist')
  assert.match(plist, /<key>CFBundleDisplayName<\/key>\s*<string>Lidscape<\/string>/)
  assert.match(plist, /<key>LSHasLocalizedDisplayName<\/key>\s*<true\/>/)
})
