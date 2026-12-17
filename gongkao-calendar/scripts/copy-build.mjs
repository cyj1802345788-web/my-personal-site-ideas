import { copyFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const source = fileURLToPath(new URL('../dist/index.html', import.meta.url))
const target = fileURLToPath(new URL('../公考背诵日历.html', import.meta.url))
const buildDirectory = fileURLToPath(new URL('../dist', import.meta.url))

copyFileSync(source, target)
rmSync(buildDirectory, { recursive: true, force: true })
console.log('已生成可直接双击打开的文件：公考背诵日历.html')
