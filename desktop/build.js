// Builds Mailerdark.app for this machine's chip. Pass --arch=x64 or --arch=arm64 to override.
const { execFileSync } = require('node:child_process')
const path = require('node:path')

async function main() {
  const { packager } = require('@electron/packager')
  const arch = process.argv.find((a) => a.startsWith('--arch='))?.slice(7) || process.arch
  const [folder] = await packager({
    dir: __dirname,
    out: path.join(__dirname, 'dist'),
    name: 'Mailerdark',
    platform: 'darwin',
    arch,
    appBundleId: 'app.mailerdark.desktop',
    overwrite: true,
    ignore: [/^\/dist/, /^\/build\.js$/],
  })
  const app = path.join(folder, 'Mailerdark.app')
  // Local ad-hoc signature, so macOS will open the app on the machine that built it
  if (process.platform === 'darwin') execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' })
  console.log(`\nBuilt ${app}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
