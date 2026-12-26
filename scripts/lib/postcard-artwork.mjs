import { readFile, readFileSync } from 'node:fs'
import path from 'node:path'

// Only declared scene IDs become URLs. Neither directory listings nor request
// paths are used to select a file on disk.
const artworkFiles = (root, collections) => {
  const files = new Map()
  for (const folder of ['landmarks', 'rights-review', 'classics']) {
    for (const { scenes } of collections[folder] ?? []) {
      // Old recipes retain their original background URL and pose.
      for (const scene of scenes) {
        const previous = scene.previousImageIds ?? (scene.previousImageId ? [scene.previousImageId] : [])
        if (!Array.isArray(previous)) {
          throw new Error(`Invalid previousImageIds for postcard: ${scene.id}`)
        }
        for (const id of [scene.id, ...previous]) {
          if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id)) {
            throw new Error(`Invalid postcard scene ID: ${id}`)
          }
          files.set(`/postcards/${folder}/${id}.webp`, path.join(root, folder, `${id}.webp`))
        }
      }
    }
  }
  return files
}

/** @returns {import('vite').Plugin} */
export const postcardArtwork = (root, collections) => {
  const files = artworkFiles(root, collections)
  return {
    name: 'postcard-artwork',
    configureServer(server) {
      // Vite watches the manifest imports in vite.config.ts. The WebP URLs
      // are plain strings, so track changes to the images explicitly.
      const images = new Set(files.values())
      server.watcher.add([...images])
      server.watcher.on('all', (_, file) => {
        if (images.has(file)) server.ws.send({ type: 'full-reload' })
      })
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0]
        if (!url?.startsWith('/postcards/')) return next()
        const file = files.get(url)
        if (!file || !['GET', 'HEAD'].includes(req.method)) {
          res.statusCode = 404
          return res.end()
        }
        readFile(file, (error, data) => {
          if (error) return next(error)
          res.setHeader('Content-Type', 'image/webp')
          res.setHeader('Cache-Control', 'no-store')
          res.end(req.method === 'HEAD' ? undefined : data)
        })
      })
    },
    generateBundle() {
      for (const [url, file] of files) {
        this.addWatchFile(file)
        this.emitFile({ type: 'asset', fileName: url.slice(1), source: readFileSync(file) })
      }
    },
  }
}
