/**
 * 工程索引生成器(平台构建钩子,随 `pnpm run build` 自动执行)。
 *
 * 产物 docs/project-index.json:
 * - quickStart:短接入说明与入口定位,仅在 README.md 存在时生成
 * - modules:src/ 每个文件的职责(取文件头注释首句)、导出符号、相对依赖
 * - uiRegistry:uiId → 源码文件:行(扫 applyUiId('x.y') 与 super('x.y'))
 * - configKeys:src/config/*.json 的键位清单
 * - assetIds:public/data/asset_manifest.json 的资源 id
 *
 * 约束:零依赖、纯正则;任何异常都吞掉并 exit 0,绝不阻断构建。
 * 本文件为平台基建,AI 不得修改。
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, relative, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function walk(dir, out = []) {
  let entries = []
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if (/\.(js|mjs|ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(full)
  }
  return out
}

function toPosix(p) {
  return p.split('\\').join('/')
}

function firstCommentLine(source) {
  const m = source.match(/\/\*\*?\s*\n\s*\*\s*(.+)/)
  if (m) return m[1].trim()
  const line = source.match(/^\/\/\s*(.+)/m)
  return line ? line[1].trim() : ''
}

function lineOf(source, index) {
  return source.slice(0, index).split('\n').length
}

function scanFile(file) {
  const source = readFileSync(file, 'utf8')
  const rel = toPosix(relative(root, file))
  const exports = []
  const exportRe = /export\s+(?:abstract\s+)?(?:class|function|const|interface|type|enum)\s+([A-Za-z0-9_]+)/g
  let m
  while ((m = exportRe.exec(source))) exports.push(m[1])

  const imports = []
  const importRe = /import\s+[^'"]*['"](\.[^'"]+)['"]/g
  while ((m = importRe.exec(source))) imports.push(m[1])

  const uiIds = []
  const uiIdRe = /(?:applyUiId\s*\([^,]+,\s*|super\s*\(\s*)['"]([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+)['"]/g
  while ((m = uiIdRe.exec(source))) {
    uiIds.push({ uiId: m[1], line: lineOf(source, m.index) })
  }

  return { path: rel, purpose: firstCommentLine(source), exports, imports, uiIds }
}

function readJsonSafe(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

try {
  const files = walk(join(root, 'src'))
  const modules = []
  const uiRegistry = {}
  const duplicateUiIds = []

  for (const file of files) {
    const info = scanFile(file)
    modules.push({
      path: info.path,
      purpose: info.purpose,
      exports: info.exports,
      imports: info.imports,
    })
    for (const item of info.uiIds) {
      if (uiRegistry[item.uiId]) duplicateUiIds.push(item.uiId)
      uiRegistry[item.uiId] = { file: info.path, line: item.line }
    }
  }

  const configKeys = {}
  const configDir = join(root, 'src', 'config')
  if (existsSync(configDir)) {
    for (const name of readdirSync(configDir)) {
      if (!name.endsWith('.json')) continue
      const data = readJsonSafe(join(configDir, name))
      if (data && typeof data === 'object') {
        configKeys[`src/config/${name}`] = Object.keys(data)
      }
    }
  }

  const manifest = readJsonSafe(join(root, 'public', 'data', 'asset_manifest.json'))
  const assetIds = Array.isArray(manifest?.assets)
    ? manifest.assets.map((slot) => slot?.id).filter(Boolean)
    : Array.isArray(manifest)
      ? manifest.map((slot) => slot?.id).filter(Boolean)
      : []

  const index = {
    version: 1,
    generatedAt: new Date().toISOString(),
    ...(existsSync(join(root, 'README.md')) ? {
      quickStart: {
        readme: 'README.md',
        htmlEntry: 'index.html',
        codeEntry: 'src/main.js',
        hostSelector: '#app',
        interfaces: {
          app: 'src/core/gameApp.js',
          system: 'src/systems/systemPort.js',
          renderer: 'src/adapters/rendererPort.js',
          canvas2d: 'src/adapters/canvas2dRendererAdapter.js',
          layout: 'src/runtime/gameLayout.js',
          ui: 'src/ui/componentBase.js',
          selfTest: 'src/self-test/projectSelfTestContract.js',
        },
        localBuild: 'pnpm run build',
      },
    } : {}),
    modules,
    uiRegistry,
    duplicateUiIds,
    configKeys,
    assetIds,
  }

  mkdirSync(join(root, 'docs'), { recursive: true })
  writeFileSync(join(root, 'docs', 'project-index.json'), JSON.stringify(index, null, 2), 'utf8')
  console.log(`[project-index] ${modules.length} modules, ${Object.keys(uiRegistry).length} uiIds`)
} catch (err) {
  // 索引失败绝不阻断构建;下次构建重试
  console.warn('[project-index] 生成失败(忽略):', err?.message || err)
}
process.exitCode = 0
