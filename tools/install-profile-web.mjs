import fs from 'node:fs'

const PROFILE = 'C:\\Users\\21289\\.dsh\\profiles\\web\\package.json'
const LINK = 'link:E:/Aemeath/projects/jarvis-splash/plugin'
const NAME = 'dsh-jarvis-splash'

const raw = fs.readFileSync(PROFILE, 'utf8')
const pkg = JSON.parse(raw)

if (pkg.dependencies[NAME]) {
  console.log('already in dependencies: ' + pkg.dependencies[NAME])
} else {
  pkg.dependencies[NAME] = LINK
  console.log('added dependency')
}

const bundles = pkg.dsh && pkg.dsh.profile && pkg.dsh.profile.bundles
if (!Array.isArray(bundles)) {
  console.log('ERROR: bundles missing')
  process.exit(1)
}
if (bundles.includes(NAME)) {
  console.log('already in bundles')
} else {
  bundles.push(NAME)
  console.log('added to bundles')
}

fs.writeFileSync(PROFILE, JSON.stringify(pkg, null, 2) + '\n', 'utf8')
console.log('written')
