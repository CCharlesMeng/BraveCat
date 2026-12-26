import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { it } from 'node:test'
import { build, createServer } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { postcardArtwork } from './postcard-artwork.mjs'

const collections = ['landmarks', 'rights-review', 'classics']
const cards = (id, previousImageIds = ['scene', 'scene-encounter']) => [{ scenes: [
  { id, previousImageIds },
  { id: 'other', previousImageId: 'original' },
] }]
const catalog = { classics: cards('scene-v3'), landmarks: cards('scene-v3'), 'rights-review': cards('scene-v3') }
const art = ['original.webp', 'other.webp', 'scene-encounter.webp', 'scene-v3.webp', 'scene.webp']
const excluded = ['removed.webp', 'cards.js', 'prompts.json', 'README.md']

const fixture = async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'bravecat-postcards-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(path.join(root, 'index.html'), '<html><head></head><body></body></html>')
  const source = path.join(root, 'art')
  for (const folder of collections) {
    const dir = path.join(source, folder)
    await mkdir(dir, { recursive: true })
    for (const name of [...art, ...excluded]) {
      await writeFile(path.join(dir, name), folder + name)
    }
  }
  return { root, source, configFile: false, logLevel: 'silent', plugins: [postcardArtwork(source, catalog)] }
}

it('serves only the declared postcard URLs in development and reloads on artwork changes', async t => {
  const { source, ...config } = await fixture(t)
  const server = await createServer({ ...config, server: { host: '127.0.0.1', port: 0 } })
  try {
    await server.listen()
    const get = file => fetch(new URL('/postcards/' + file, server.resolvedUrls.local[0]))
    for (const folder of collections) {
      for (const file of art) {
        const response = await get(folder + '/' + file + '?t=1')
        assert.equal(response.headers.get('content-type'), 'image/webp')
        assert.equal(await response.text(), folder + file)
      }
      for (const file of excluded) {
        assert.equal((await get(folder + '/' + file)).status, 404)
      }
    }
    const send = t.mock.method(server.ws, 'send', () => {})
    server.watcher.emit('all', 'change', path.join(source, 'landmarks/removed.webp'))
    assert.equal(send.mock.callCount(), 0)
    server.watcher.emit('all', 'change', path.join(source, 'landmarks/scene.webp'))
    assert.equal(send.mock.calls[0].arguments[0].type, 'full-reload')
  } finally {
    await server.close()
  }
})

it('builds and precaches only the declared WebP art, failing if a declared file is missing', async t => {
  const { source, ...config } = await fixture(t)
  await build({
    ...config,
    plugins: [...config.plugins, VitePWA({ workbox: { globPatterns: ['**/*.webp'] } })],
  })
  const dist = path.join(config.root, 'dist')
  const sw = await readFile(path.join(dist, 'sw.js'), 'utf8')
  for (const folder of collections) {
    assert.deepEqual((await readdir(path.join(dist, 'postcards', folder))).sort(), art)
    for (const file of art) {
      assert.ok(sw.includes(`postcards/${folder}/${file}`))
      assert.equal(await readFile(path.join(dist, 'postcards', folder, file), 'utf8'), folder + file)
    }
  }
  assert.ok(!sw.includes('removed.webp'))
  await rm(path.join(source, 'landmarks/scene-encounter.webp'))
  await assert.rejects(build(config), /scene-encounter\.webp/)
})

it('validates both current and legacy IDs before resolving image paths', () => {
  const source = path.join(tmpdir(), 'postcard-art')
  assert.throws(() => postcardArtwork(source, {
    ...catalog, landmarks: cards('../rights-review/scene'),
  }), /Invalid postcard scene ID/)
  assert.throws(() => postcardArtwork(source, {
    ...catalog, landmarks: cards('scene-v3', ['scene', '../rights-review/scene']),
  }), /Invalid postcard scene ID/)
  assert.throws(() => postcardArtwork(source, {
    ...catalog, landmarks: cards('scene-v3', 'scene'),
  }), /Invalid previousImageIds/)
})
