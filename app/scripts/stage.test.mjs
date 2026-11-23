import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

test('the staged lid bridge supports the minimum macOS version of the app', {
  skip: process.platform !== 'darwin' && 'The lid bridge is built on macOS',
}, async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
  const fixture = await mkdtemp(join(tmpdir(), 'lidscape-stage-target-'))
  try {
    for (const dir of ['app/scripts', 'app/src-tauri', 'bridge', 'screensaver', 'src', 'assets']) {
      await mkdir(join(fixture, dir), { recursive: true })
    }
    for (const file of ['app/scripts/stage.sh', 'app/src-tauri/tauri.conf.json', 'bridge/LidBridge.swift']) {
      await copyFile(join(root, file), join(fixture, file))
    }
    await writeFile(join(fixture, 'index.html'), '')
    // Stop staging after it has compiled the bridge, without building or signing other bundles.
    await writeFile(join(fixture, 'screensaver/build.sh'), 'exit 85\n')
    const result = spawnSync('sh', ['scripts/stage.sh'], {
      cwd: join(fixture, 'app'), encoding: 'utf8', timeout: 30000,
    })
    assert.equal(result.status, 85, result.stderr || result.stdout)
    const binary = join(fixture, 'app/src-tauri/binaries/lid-bridge-aarch64-apple-darwin')
    const info = execFileSync('xcrun', ['vtool', '-show-build', binary], { encoding: 'utf8' })
    const minimum = JSON.parse(await readFile(join(fixture, 'app/src-tauri/tauri.conf.json'), 'utf8')).bundle.macOS.minimumSystemVersion
    const actual = info.match(/\bminos\s+(\S+)/)?.[1]
    assert.ok(actual, 'The bridge has no minimum macOS version')
    const parts = version => {
      const result = version.split('.').map(Number)
      while (result.length > 1 && result.at(-1) === 0) result.pop()
      return result
    }
    assert.deepEqual(parts(actual), parts(minimum))
    const plist = join(fixture, 'Info.plist')
    await writeFile(plist, `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>LSMinimumSystemVersion</key><string>${minimum}</string></dict></plist>`)
    const check = join(root, 'app/scripts/check-macos-target.py')
    execFileSync('python3', [check, plist, binary])
    await writeFile(plist, '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>LSMinimumSystemVersion</key><string>99.0</string></dict></plist>')
    assert.notEqual(spawnSync('python3', [check, plist, binary]).status, 0)
  } finally {
    await rm(fixture, { recursive: true, force: true })
  }
})

test('the release check rejects executables for another platform or architecture', {
  skip: process.platform !== 'darwin' && 'The release check uses macOS tools',
}, async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
  const fixture = await mkdtemp(join(tmpdir(), 'lidscape-target-platform-'))
  try {
    const plist = join(fixture, 'Info.plist')
    await writeFile(plist, '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>LSMinimumSystemVersion</key><string>14.4</string></dict></plist>')
    const check = join(root, 'app/scripts/check-macos-target.py')
    // Minimal Mach-O headers let the actual macOS tools identify these targets.
    for (const [name, cpu, subtype, platform, expected] of [
      ['mac-arm', 0x0100000c, 0, 1, 0],
      ['ios-arm', 0x0100000c, 0, 2, 1],
      ['mac-intel', 0x01000007, 3, 1, 1],
    ]) {
      const data = Buffer.alloc(56)
      for (const [index, value] of [0xfeedfacf, cpu, subtype, 6, 1, 24, 0, 0, 0x32, 24, platform, 0x000e0400, 0x001b0000, 0].entries()) {
        data.writeUInt32LE(value, index * 4)
      }
      const binary = join(fixture, name)
      await writeFile(binary, data)
      const result = spawnSync('python3', [check, plist, binary], { encoding: 'utf8' })
      assert.equal(result.status, expected, result.stderr)
    }
    const stub = join(fixture, 'xcrun')
    await writeFile(stub, '#!/bin/sh\nfor arg in "$@"; do\n  if [ "$arg" = "-verify_arch" ]; then\n    echo "simulated verification failure" >&2\n    exit 1\n  fi\ndone\nexec /usr/bin/xcrun "$@"\n')
    await chmod(stub, 0o755)
    const failed = spawnSync('python3', [check, plist, join(fixture, 'mac-arm')], {
      encoding: 'utf8', env: { ...process.env, PATH: `${fixture}:${process.env.PATH}` },
    })
    assert.notEqual(failed.status, 0)
    assert.match(failed.stderr, /architectures: arm64/)
    assert.match(failed.stderr, /simulated verification failure/)
  } finally {
    await rm(fixture, { recursive: true, force: true })
  }
})

test('the app icon compiles to an asset catalog under the name Info.plist gives', {
  skip: process.platform !== 'darwin' && 'actool runs on macOS',
}, async () => {
  const app = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const out = await mkdtemp(join(tmpdir(), 'lidscape-appicon-'))
  try {
    const partial = join(out, 'partial.plist')
    execFileSync('xcrun', ['actool', join(app, 'design/AppIcon.icon'), '--compile', out,
      '--platform', 'macosx', '--minimum-deployment-target', '14.4', '--app-icon', 'AppIcon',
      '--output-partial-info-plist', partial, '--output-format', 'human-readable-text'])
    assert.ok((await readFile(join(out, 'Assets.car'))).length > 0)
    const named = execFileSync('plutil', ['-extract', 'CFBundleIconName', 'raw', partial], { encoding: 'utf8' }).trim()
    const info = execFileSync('plutil', ['-extract', 'CFBundleIconName', 'raw', join(app, 'src-tauri/Info.plist')], { encoding: 'utf8' }).trim()
    assert.equal(info, named)
    const files = JSON.parse(await readFile(join(app, 'src-tauri/tauri.conf.json'), 'utf8')).bundle.macOS.files
    assert.equal(files['Resources/Assets.car'], 'target/appicon/Assets.car')
  } finally {
    await rm(out, { recursive: true, force: true })
  }
})
