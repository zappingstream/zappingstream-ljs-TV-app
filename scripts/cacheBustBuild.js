/* eslint-env node */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const buildDir = path.resolve(__dirname, '..', 'build')
const bundlePath = path.join(buildDir, 'appBundle.js')
const startAppPath = path.join(buildDir, 'startApp.js')
const indexPath = path.join(buildDir, 'index.html')
const htaccessPath = path.join(buildDir, '.htaccess')

if (!fs.existsSync(bundlePath) || !fs.existsSync(startAppPath) || !fs.existsSync(indexPath)) {
  console.error('No se encontraron los archivos compilados en build/. Ejecutá lng build primero.')
  process.exit(1)
}

const bundleBuffer = fs.readFileSync(bundlePath)
const hash = crypto.createHash('sha256').update(bundleBuffer).digest('hex').slice(0, 10)

// 1. Crear copia versionada del bundle principal para romper cualquier caché de CDN / Smart TV
const hashedBundleName = `appBundle.${hash}.js`
fs.copyFileSync(bundlePath, path.join(buildDir, hashedBundleName))

// 2. Parchear startApp.js para pedir el bundle y JSONs con el hash actual
let startAppCode = fs.readFileSync(startAppPath, 'utf8')
startAppCode = startAppCode
  .replace(
    /['"]\.\/appBundle(?:\.[a-f0-9]+)?\.js(?:\?v=[^'"]*)?['"]/g,
    `'./${hashedBundleName}?v=${hash}'`,
  )
  .replace(/['"]\.\/metadata\.json(?:\?v=[^'"]*)?['"]/g, `'./metadata.json?v=${hash}'`)
  .replace(/['"]\.\/settings\.json(?:\?v=[^'"]*)?['"]/g, `'./settings.json?v=${hash}'`)

fs.writeFileSync(startAppPath, startAppCode, 'utf8')

const hashedStartAppName = `startApp.${hash}.js`
fs.writeFileSync(path.join(buildDir, hashedStartAppName), startAppCode, 'utf8')

// 3. Parchear index.html con meta no-cache y el startApp.<hash>.js único
let indexHtml = fs.readFileSync(indexPath, 'utf8')
if (indexHtml.indexOf('Cache-Control') === -1) {
  indexHtml = indexHtml.replace(
    '<meta charset="UTF-8" />',
    [
      '<meta charset="UTF-8" />',
      '        <meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate" />',
      '        <meta http-equiv="Pragma" content="no-cache" />',
      '        <meta http-equiv="Expires" content="0" />',
    ].join('\n'),
  )
}
indexHtml = indexHtml.replace(
  /src=["']\.\/startApp(?:\.[a-f0-9]+)?\.js(?:\?v=[^"']*)?["']/g,
  `src="./${hashedStartAppName}?v=${hash}"`,
)
fs.writeFileSync(indexPath, indexHtml, 'utf8')

// 4. Generar .htaccess para evitar que el hosting cachee index.html o settings.json
const htaccessContent = `<IfModule mod_headers.c>
  <FilesMatch "\\.(html|json)$">
    Header set Cache-Control "no-cache, no-store, must-revalidate"
    Header set Pragma "no-cache"
    Header set Expires "0"
  </FilesMatch>
</IfModule>
`
fs.writeFileSync(htaccessPath, htaccessContent, 'utf8')

console.log(`✔ Cache-busting aplicado en build/ (versión: ${hash})`)
