/* eslint-env node */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const buildDir = path.resolve(__dirname, '..', 'build')
const es5BundlePath = path.join(buildDir, 'appBundle.es5.js')
const es6BundlePath = path.join(buildDir, 'appBundle.js')
const startAppPath = path.join(buildDir, 'startApp.js')
const indexPath = path.join(buildDir, 'index.html')
const htaccessPath = path.join(buildDir, '.htaccess')

const primaryBundlePath = fs.existsSync(es5BundlePath) ? es5BundlePath : es6BundlePath

if (!fs.existsSync(primaryBundlePath) || !fs.existsSync(startAppPath) || !fs.existsSync(indexPath)) {
  console.error('No se encontraron los archivos compilados en build/. Ejecutá lng build primero.')
  process.exit(1)
}

const bundleBuffer = fs.readFileSync(primaryBundlePath)
const hash = crypto.createHash('sha256').update(bundleBuffer).digest('hex').slice(0, 10)

if (fs.existsSync(es6BundlePath)) {
  fs.copyFileSync(es6BundlePath, path.join(buildDir, `appBundle.${hash}.js`))
}
if (fs.existsSync(es5BundlePath)) {
  fs.copyFileSync(es5BundlePath, path.join(buildDir, `appBundle.es5.${hash}.js`))
}

// Parchear loadAppBundle en startApp.js para cargar tanto ES5 como ES6 con hash anti-caché
let startAppCode = fs.readFileSync(startAppPath, 'utf8')
startAppCode = startAppCode
  .replace(
    "var filename = !esEnv || esEnv === 'es6' ? './appBundle.js' : './appBundle.' + esEnv + '.js';",
    `var filename = !esEnv || esEnv === 'es6' ? './appBundle.${hash}.js?v=${hash}' : './appBundle.' + esEnv + '.${hash}.js?v=${hash}';`,
  )
  .replace(/['"]\.\/metadata\.json(?:\?v=[^'"]*)?['"]/g, `'./metadata.json?v=${hash}'`)
  .replace(/['"]\.\/settings\.json(?:\?v=[^'"]*)?['"]/g, `'./settings.json?v=${hash}'`)

fs.writeFileSync(startAppPath, startAppCode, 'utf8')

const hashedStartAppName = `startApp.${hash}.js`
fs.writeFileSync(path.join(buildDir, hashedStartAppName), startAppCode, 'utf8')

let indexHtml = fs.readFileSync(indexPath, 'utf8')
if (indexHtml.indexOf('Cache-Control') === -1) {
  indexHtml = indexHtml.replace(
    '<meta charset="UTF-8" />',
    [
      '<meta charset="UTF-8" />',
      '        <meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate" />',
      '        <meta http-equiv="Pragma" content="no-cache" />',
      '        <meta http-equiv="Expires" content="0" />',
      '        <style>html,body{background:#141414;margin:0;padding:0;overflow:hidden;}</style>',
    ].join('\n'),
  )
}
indexHtml = indexHtml.replace(
  /src=["']\.\/startApp(?:\.[a-f0-9]+)?\.js(?:\?v=[^"']*)?["']/g,
  `src="./${hashedStartAppName}?v=${hash}"`,
)
fs.writeFileSync(indexPath, indexHtml, 'utf8')

const htaccessContent = `<IfModule mod_headers.c>
  <FilesMatch "\\.(html|json)$">
    Header set Cache-Control "no-cache, no-store, must-revalidate"
    Header set Pragma "no-cache"
    Header set Expires "0"
  </FilesMatch>
</IfModule>
`
fs.writeFileSync(htaccessPath, htaccessContent, 'utf8')

console.log(`✔ Cache-busting ES5+ES6 aplicado en build/ (versión: ${hash})`)
