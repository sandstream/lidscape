import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const scripts = dirname(fileURLToPath(import.meta.url))

async function runRelease(scenario) {
  const root = await mkdtemp(join(tmpdir(), 'lidscape-release-preserve-test-'))
  const app = join(root, 'app')
  const bin = join(root, 'bin')
  const output = join(app, 'src-tauri/target/release/bundle/dmg')
  try {
    for (const dir of [join(app, 'scripts'), output, bin, join(root, 'home'), join(root, 'tmp')]) {
      await mkdir(dir, { recursive: true })
    }
    // Replace only absolute macOS tool paths so the full release script can run
    // with temporary fixtures and cannot mount an image or contact Apple.
    const release = (await readFile(join(scripts, 'build-dmg.sh'), 'utf8'))
      .replace('/usr/bin/ditto', 'ditto')
      .replace('/usr/libexec/PlistBuddy', 'PlistBuddy')
    await writeFile(join(app, 'scripts/build-dmg.sh'), release)
    await writeFile(join(root, 'home/test-case'), scenario)
    await writeFile(join(root, 'home/fixture-env'), `TEST_CASE=$(cat "$HOME/test-case")
TEST_TARGET="$(dirname "$HOME")/target-path"
TEST_COLLISION="$(dirname "$HOME")/collision-path"
TEST_SIGN_TRACE="$(dirname "$HOME")/signature-check"
TEST_DETACH_TRACE="$(dirname "$HOME")/detach-trace"
TEST_MOUNTPOINT="$(dirname "$HOME")/mountpoint"
`)
    await writeFile(join(app, 'scripts/stage.sh'), `printf '%s' "\${APPLE_SIGNING_IDENTITY-}" > "$HOME/stage-identity"
printf '%s' "\${CARGO_NET_OFFLINE-}" > "$HOME/stage-offline"
printf '%s' "\${LIDSCAPE_NOTARIZE_WALLPAPER-}" > "$HOME/stage-notarize-wallpaper"
printf '%s' "\${PLAYWRIGHT_BROWSERS_PATH-}" > "$HOME/stage-browser-path"
env | cut -d= -f1 | sort > "$HOME/stage-envnames"
exit 0
`)
    await writeFile(join(app, 'scripts/check-macros.sh'), 'exit 0\n')
    await writeFile(join(app, 'scripts/check-macos-target.py'), 'pass\n')
    await writeFile(join(app, 'src-tauri/tauri.conf.json'), '{"version": "0.2.0"}\n')
    const previous = join(output, 'Lidscape_0.2.0_aarch64.dmg')
    const sibling = join(output, 'older-candidate.dmg')
    await writeFile(previous, 'previous candidate')
    await writeFile(sibling, 'another candidate')
    if (scenario === 'invalid-published-signature' || scenario === 'signed-success' || scenario === 'adhoc' || scenario === 'adhoc-from-root') {
      const config = join(root, 'home/.config/lidscape')
      const keys = join(root, 'home/.private_keys')
      await mkdir(config, { recursive: true })
      await mkdir(keys, { recursive: true })
      await writeFile(join(config, 'notarize.env'), 'touch "$HOME/notarize-config-read"\nAPPLE_API_KEY=TEST\nAPPLE_API_ISSUER=TEST\n')
      await writeFile(join(keys, 'AuthKey_TEST.p8'), 'test fixture')
    }
    const tools = {
      security: `#!/bin/sh
touch "$HOME/security-called"
if [ "$TEST_CASE" = invalid-published-signature ] || [ "$TEST_CASE" = signed-success ]; then
  echo '1) 000000000000 "Developer ID Application: Test (VDE8E369XE)"'
fi
exit 0
`,
      bunx: `#!/bin/sh
printf '%s\\n' "$@" > "$HOME/bunx-args"
printf '%s' "\${CARGO_TARGET_DIR-}" > "$TEST_TARGET"
output="\${CARGO_TARGET_DIR:-src-tauri/target}/release/bundle/dmg"
rm -rf "$output"
mkdir -p "$output"
printf 'new candidate' > "$output/Lidscape_0.2.0_aarch64.dmg"
[ "$TEST_CASE" != failed ]
`,
      hdiutil: `#!/bin/sh
if [ "$1" = detach ] && { [ "$TEST_CASE" = detach-fails ] || [ "$TEST_CASE" = detach-once ] || [ "$TEST_CASE" = attach-interrupt ] || [ "$TEST_CASE" = attach-fails ]; }; then
  previous=0
  [ ! -f "$TEST_DETACH_TRACE" ] || previous=1
  printf 'detach\n' >> "$TEST_DETACH_TRACE"
  if [ "$TEST_CASE" = detach-fails ] || [ "$TEST_CASE" = attach-interrupt ] || [ "$TEST_CASE" = attach-fails ] || [ "$previous" = 0 ]; then exit 1; fi
fi
if [ "$1" = attach ]; then
  while [ "$1" != -mountpoint ]; do shift; done
  mountpoint=$2
  printf '%s' "$mountpoint" > "$TEST_MOUNTPOINT"
  app="$mountpoint/Lidscape.app/Contents"
  mkdir -p "$app/MacOS" "$app/Resources/LidscapeScreenSaver.saver/Contents/Resources/web"
  mkdir -p "$app/Resources/LidscapeScreenSaver.saver/Contents/Resources/Lidscape Sensor.app/Contents/MacOS"
  mkdir -p "$app/Resources/LidscapeScreenSaver.saver/Contents/MacOS"
  touch "$app/Resources/LidscapeScreenSaver.saver/Contents/Resources/web/saver.js"
  touch "$app/Resources/Lidscape Wallpaper.zip"
  touch "$app/MacOS/lidscape" "$app/MacOS/lid-bridge"
  chmod +x "$app/MacOS/lidscape" "$app/MacOS/lid-bridge"
  if [ "$TEST_CASE" = attach-interrupt ] || [ "$TEST_CASE" = attach-interrupt-detached ]; then kill -TERM "$PPID"; fi
  if [ "$TEST_CASE" = attach-fails ]; then exit 1; fi
fi
exit 0
`,
      codesign: `#!/bin/sh
if [ "$TEST_CASE" = invalid ] && [ "$1" = --verify ]; then exit 1; fi
case "$3" in
  */candidate.dmg)
    if [ "$TEST_CASE" = invalid-published-signature ]; then
      printf reached > "$TEST_SIGN_TRACE"
      exit 1
    fi
    ;;
esac
case "$1" in
  -d) echo com.apple.security.device.camera ;;
  -dv) echo Authority=AdHoc ;;
esac
exit 0
`,
      ditto: '#!/bin/sh\nmkdir -p "$4/Lidscape Wallpaper.app"\n',
      PlistBuddy: '#!/bin/sh\nexit 0\n',
      xcrun: '#!/bin/sh\n[ "$1" != notarytool ] || touch "$HOME/notary-called"\nexit 0\n',
      spctl: '#!/bin/sh\necho "source=Notarized Developer ID"\n',
      mktemp: `#!/bin/sh
result=$(/usr/bin/mktemp "$@") || exit $?
case "$2" in
  */.lidscape-candidate.*)
    if [ "$TEST_CASE" = collision ]; then
      target="$(dirname "$result")/Lidscape_0.2.0_aarch64_\${result##*.}.dmg"
      printf 'reserved candidate' > "$target"
      printf '%s' "$target" > "$TEST_COLLISION"
    fi
    ;;
esac
printf '%s\\n' "$result"
`,
    }
    for (const [name, body] of Object.entries(tools)) {
      await writeFile(join(bin, name), body.replace('#!/bin/sh\n', '#!/bin/sh\n. "$HOME/fixture-env"\n'))
      await chmod(join(bin, name), 0o755)
    }
    const env = { ...process.env, HOME: join(root, 'home'), TMPDIR: join(root, 'tmp'), PATH: `${bin}:${process.env.PATH}`,
      TEST_CASE: scenario, TEST_TARGET: join(root, 'target-path'), TEST_COLLISION: join(root, 'collision-path'),
      TEST_SIGN_TRACE: join(root, 'signature-check'), TEST_DETACH_TRACE: join(root, 'detach-trace'),
      TEST_MOUNTPOINT: join(root, 'mountpoint') }
    if (scenario === 'custom-target' || scenario === 'adhoc-custom-target') env.CARGO_TARGET_DIR = join(root, 'custom-target')
    else delete env.CARGO_TARGET_DIR
    for (const key of Object.keys(env)) if (key.startsWith('APPLE_')) delete env[key]
    if (scenario === 'adhoc' || scenario === 'adhoc-from-root' || scenario === 'adhoc-internal-unsafe') Object.assign(env, {
      APPLE_SIGNING_IDENTITY: 'unwanted-identity', APPLE_API_KEY: 'fake-key', APPLE_API_ISSUER: 'fake-issuer',
      APPLE_API_KEY_PATH: 'fake-path', APPLE_ID: 'fake-id', APPLE_PASSWORD: 'fake-password',
      APPLE_TEAM_ID: 'fake-team', APPLE_CERTIFICATE: 'fake-cert', APPLE_CERTIFICATE_PASSWORD: 'fake-cert-password',
      API_PRIVATE_KEYS_DIR: 'fake-dir', TAURI_SIGNING_PRIVATE_KEY: 'fake-key',
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: 'fake-password', KEYCHAIN_PASSWORD: 'fake-password',
      LIDSCAPE_NOTARIZE_WALLPAPER: '1', PLAYWRIGHT_BROWSERS_PATH: 'fake-private-browser-dir',
    })
    if (scenario === 'adhoc-internal-unsafe') Object.assign(env, { LIDSCAPE_ADHOC_CLEAN: '1', APPLE_SIGNING_IDENTITY: '-' })
    if (scenario === 'adhoc-internal-online') {
      delete env.CARGO_NET_OFFLINE
      delete env.LIDSCAPE_NOTARIZE_WALLPAPER
      Object.assign(env, { LIDSCAPE_ADHOC_CLEAN: '1', APPLE_SIGNING_IDENTITY: '-' })
    }
    const args = [scenario === 'adhoc-from-root' ? 'app/scripts/build-dmg.sh' : 'scripts/build-dmg.sh',
      ...(['adhoc', 'adhoc-from-root', 'adhoc-custom-target'].includes(scenario) ? ['--ad-hoc'] : ['adhoc-internal-unsafe', 'adhoc-internal-online'].includes(scenario) ? ['--ad-hoc-clean'] : [])]
    const result = spawnSync('sh', args, { cwd: scenario === 'adhoc-from-root' ? root : app, env, encoding: 'utf8', timeout: 30000 })
    const readOptional = path => readFile(path, 'utf8').catch(error => {
      if (error.code === 'ENOENT') return null
      throw error
    })
    const files = await readdir(output)
    const contents = Object.fromEntries(await Promise.all(files.map(async file => [file, await readOptional(join(output, file))])))
    const collision = await readOptional(join(root, 'collision-path'))
    const target = await readOptional(join(root, 'target-path'))
    const privateDmg = target && await readOptional(join(target, 'release/bundle/dmg/Lidscape_0.2.0_aarch64.dmg'))
    return { status: result.status, stdout: result.stdout, stderr: result.stderr, target, privateDmg,
      detachTrace: await readOptional(join(root, 'detach-trace')), mountpoint: await readOptional(join(root, 'mountpoint')),
      previous: contents['Lidscape_0.2.0_aarch64.dmg'], sibling: contents['older-candidate.dmg'], files, contents,
      stageIdentity: await readOptional(join(root, 'home/stage-identity')), stageEnv: await readOptional(join(root, 'home/stage-envnames')),
      stageOffline: await readOptional(join(root, 'home/stage-offline')), bunxArgs: await readOptional(join(root, 'home/bunx-args')),
      stageNotarizeWallpaper: await readOptional(join(root, 'home/stage-notarize-wallpaper')),
      stageBrowserPath: await readOptional(join(root, 'home/stage-browser-path')),
      securityCalled: await readOptional(join(root, 'home/security-called')), notaryCalled: await readOptional(join(root, 'home/notary-called')),
      configRead: await readOptional(join(root, 'home/notarize-config-read')),
      collision: collision && contents[collision.split('/').at(-1)], signTrace: await readOptional(join(root, 'signature-check')) }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

test('ad hoc builds do not use inherited signing or notarization credentials', async () => {
  const result = await runRelease('adhoc')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stageIdentity, '-')
  assert.equal(result.securityCalled, null)
  assert.equal(result.notaryCalled, null)
  assert.equal(result.configRead, null)
  assert.equal(result.stageOffline, 'true')
  assert.equal(result.stageNotarizeWallpaper, '')
  assert.equal(result.stageBrowserPath, 'fake-private-browser-dir')
  assert.match(result.bunxArgs, /^--no-install\n/)
  const names = result.stageEnv.trim().split('\n')
  assert.deepEqual(names.filter(name => name.startsWith('APPLE_')), ['APPLE_SIGNING_IDENTITY'])
  assert.ok(!names.includes('API_PRIVATE_KEYS_DIR'))
  assert.ok(!names.includes('TAURI_SIGNING_PRIVATE_KEY'))
  assert.ok(!names.includes('TAURI_SIGNING_PRIVATE_KEY_PASSWORD'))
  assert.ok(!names.includes('KEYCHAIN_PASSWORD'))
  assert.ok(!names.includes('LIDSCAPE_NOTARIZE_WALLPAPER'))
  assert.ok(result.files.some(name => /_adhoc_.*\.dmg$/.test(name)))
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
})

test('the internal ad hoc entry point rejects inherited signing credentials', async () => {
  const result = await runRelease('adhoc-internal-unsafe')
  assert.notEqual(result.status, 0)
  assert.equal(result.stageIdentity, null)
  assert.equal(result.securityCalled, null)
  assert.equal(result.notaryCalled, null)
  assert.equal(result.configRead, null)
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
})

test('the internal ad hoc entry point requires Cargo offline mode', async () => {
  const result = await runRelease('adhoc-internal-online')
  assert.notEqual(result.status, 0)
  assert.equal(result.stageIdentity, null)
  assert.equal(result.securityCalled, null)
  assert.equal(result.notaryCalled, null)
})

test('ad hoc builds work when launched from the project root', async () => {
  const result = await runRelease('adhoc-from-root')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stageIdentity, '-')
  assert.equal(result.securityCalled, null)
  assert.equal(result.configRead, null)
  assert.equal(result.notaryCalled, null)
})

test('ad hoc builds reject a custom Cargo target before any signing lookup', async () => {
  const result = await runRelease('adhoc-custom-target')
  assert.notEqual(result.status, 0)
  assert.equal(result.securityCalled, null)
  assert.equal(result.stageIdentity, null)
  assert.equal(result.notaryCalled, null)
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
})

test('the normal release still uses a configured signing identity and notarization', async () => {
  const result = await runRelease('signed-success')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stageIdentity, /^Developer ID Application:/)
  assert.equal(result.securityCalled, '')
  assert.equal(result.configRead, '')
  assert.equal(result.notaryCalled, '')
  assert.equal(result.stageNotarizeWallpaper, '1')
  assert.ok(result.files.some(name => /^Lidscape_0\.2\.0_aarch64_(?!adhoc_).+\.dmg$/.test(name)))
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
})

test('a failed release preserves all existing candidates', async () => {
  const result = await runRelease('failed')
  assert.notEqual(result.status, 0)
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
  assert.equal(result.files.length, 2)
})

test('a successful release adds a new candidate without replacing existing files', async () => {
  const result = await runRelease('success')
  assert.equal(result.status, 0, result.stderr || result.stdout)
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
  assert.equal(result.files.length, 3)
  assert.equal(Object.values(result.contents).filter(value => value === 'new candidate').length, 1)
  assert.match(result.target, /lidscape-release\./)
})

test('a validation failure preserves candidates and does not publish a new file', async () => {
  const result = await runRelease('invalid')
  assert.notEqual(result.status, 0)
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
  assert.equal(result.files.length, 2)
})

test('a failed detach preserves the mounted image and reports its build directory', async () => {
  const result = await runRelease('detach-fails')
  assert.notEqual(result.status, 0)
  assert.equal(result.detachTrace, 'detach\ndetach\n')
  assert.equal(result.privateDmg, 'new candidate')
  assert.ok(result.stderr.includes(dirname(result.target)))
  assert.ok(result.stderr.includes(result.mountpoint))
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
  assert.equal(result.files.length, 2)
})

test('an interrupted attach preserves its image when mount state is uncertain', async () => {
  const result = await runRelease('attach-interrupt')
  assert.notEqual(result.status, 0)
  assert.equal(result.privateDmg, 'new candidate')
  assert.match(result.stderr, /Could not detach/)
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
})

test('an interrupted attach cleans up after a confirmed detach', async () => {
  const result = await runRelease('attach-interrupt-detached')
  assert.notEqual(result.status, 0)
  assert.equal(result.privateDmg, null)
  assert.doesNotMatch(result.stderr, /Could not detach/)
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
})

test('an unsuccessful attach preserves its image if detach also fails', async () => {
  const result = await runRelease('attach-fails')
  assert.notEqual(result.status, 0)
  assert.equal(result.privateDmg, 'new candidate')
  assert.match(result.stderr, /Could not detach/)
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
})

test('a successful detach retry permits private build cleanup', async () => {
  const result = await runRelease('detach-once')
  assert.notEqual(result.status, 0)
  assert.equal(result.detachTrace, 'detach\ndetach\n')
  assert.equal(result.privateDmg, null)
  assert.equal(result.stderr.includes('The build remains at'), false)
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
  assert.equal(result.files.length, 2)
})

test('a copied signed candidate is verified before publication', async () => {
  const result = await runRelease('invalid-published-signature')
  assert.notEqual(result.status, 0)
  assert.equal(result.signTrace, 'reached')
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
  assert.equal(result.files.length, 2)
})

test('a caller-provided Cargo target stops before building', async () => {
  const result = await runRelease('custom-target')
  assert.notEqual(result.status, 0)
  assert.equal(result.target, null)
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
  assert.equal(result.files.length, 2)
})

test('a publication name collision never overwrites the other candidate', async () => {
  const result = await runRelease('collision')
  assert.notEqual(result.status, 0)
  assert.equal(result.previous, 'previous candidate')
  assert.equal(result.sibling, 'another candidate')
  assert.equal(result.collision, 'reserved candidate')
  assert.equal(Object.values(result.contents).filter(value => value === 'new candidate').length, 0)
})

test('the macro check repairs only the configured Cargo target', async () => {
  const root = await mkdtemp(join(tmpdir(), 'lidscape-release-macros-test-'))
  try {
    const scriptDir = join(root, 'app/scripts')
    const sourceTarget = join(root, 'app/src-tauri/target/release/deps')
    const privateTarget = join(root, 'private-target')
    const privateDeps = join(privateTarget, 'release/deps')
    const bin = join(root, 'bin')
    for (const dir of [scriptDir, sourceTarget, privateDeps, bin]) await mkdir(dir, { recursive: true })
    await writeFile(join(scriptDir, 'check-macros.sh'), await readFile(join(scripts, 'check-macros.sh')))
    const original = join(sourceTarget, 'libexisting.dylib')
    const damaged = join(privateDeps, 'libdamaged.dylib')
    await writeFile(original, 'keep')
    await writeFile(damaged, 'bad')
    await writeFile(join(bin, 'python3'), '#!/bin/sh\necho "mis-aligned LINKEDIT string pool" >&2\nexit 1\n')
    await chmod(join(bin, 'python3'), 0o755)
    const result = spawnSync('sh', [join(scriptDir, 'check-macros.sh')], {
      encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, CARGO_TARGET_DIR: privateTarget },
    })
    assert.equal(result.status, 0, result.stderr)
    assert.equal(await readFile(original, 'utf8'), 'keep')
    await assert.rejects(readFile(damaged), { code: 'ENOENT' })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
