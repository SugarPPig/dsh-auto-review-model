// Build the shareable tarball: compiled plugin files plus the small runtime
// dependency (@deepseek-ai/schemastery and its cosmokit dependency) bundled in.
// Usage: npm run pack:share  (writes dist/dsh-auto-review-model-<version>.tgz)
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const pluginDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = join(pluginDir, 'dist')
const manifest = JSON.parse(readFileSync(join(pluginDir, 'package.json'), 'utf8'))
const staging = mkdtempSync(join(tmpdir(), 'dsh-auto-review-model-pack-'))

try {
  const packageDir = join(staging, 'package')
  mkdirSync(packageDir, { recursive: true })
  for (const file of manifest.files) cpSync(join(pluginDir, file), join(packageDir, file), { recursive: true })

  // npm pack includes bundledDependencies and their transitive dependencies
  // from node_modules; consumers therefore need no registry or native build.
  const bundled = manifest.bundledDependencies ?? []
  for (const name of bundled) {
    cpSync(join(pluginDir, 'node_modules', name), join(packageDir, 'node_modules', name), { recursive: true })
  }
  writeFileSync(join(packageDir, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')

  mkdirSync(distDir, { recursive: true })
  execFileSync('npm', ['pack', '--pack-destination', distDir], { cwd: packageDir, stdio: 'inherit', shell: true })
} finally {
  rmSync(staging, { recursive: true, force: true })
}
