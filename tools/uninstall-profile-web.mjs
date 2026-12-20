import fs from 'node:fs'

const PROFILE = 'C:\\Users\\21289\\.dsh\\profiles\\web\\package.json'
const NAME = 'dsh-jarvis-splash'
const pkg = JSON.parse(fs.readFileSync(PROFILE, 'utf8'))

if (pkg.dependencies && pkg.dependencies[NAME]) {
  delete pkg.dependencies[NAME]
  console.log('removed dependency')
}
const bundles = pkg.dsh && pkg.dsh.profile && pkg.dsh.profile.bundles
if (Array.isArray(bundles)) {
  const at = bundles.indexOf(NAME)
  if (at !== -1) {
    bundles.splice(at, 1)
    console.log('removed from bundles')
  }
}
fs.writeFileSync(PROFILE, JSON.stringify(pkg, null, 2) + '\n', 'utf8')
console.log('done')
