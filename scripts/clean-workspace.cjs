const fs = require('fs')
const path = require('path')

const rootDir = path.resolve(__dirname, '..')

removeDirectory(path.join(rootDir, 'node_modules'))
removeWorkspaceNodeModules(path.join(rootDir, 'packages'))
removeWorkspaceNodeModules(path.join(rootDir, 'apps'))

function removeWorkspaceNodeModules(workspaceDir) {
  if (!fs.existsSync(workspaceDir)) {
    return
  }

  for (const entry of fs.readdirSync(workspaceDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue
    }

    removeDirectory(path.join(workspaceDir, entry.name, 'node_modules'))
  }
}

function removeDirectory(targetDir) {
  fs.rmSync(targetDir, {
    recursive: true,
    force: true,
  })
}
