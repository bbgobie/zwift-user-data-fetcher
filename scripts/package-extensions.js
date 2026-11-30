const { execFile } = require('node:child_process');
const {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile
} = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);
const repositoryRoot = path.resolve(__dirname, '..');
const extensionSource = path.join(repositoryRoot, 'extension');
const packagesDirectory = path.join(repositoryRoot, 'dist', 'extension-packages');

async function listFiles(directory, relativeDirectory = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const relativePath = path.posix.join(relativeDirectory, entry.name);
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFiles(absolutePath, relativePath));
    } else if (entry.isFile()) {
      files.push(relativePath);
    } else {
      throw new Error(`Unsupported extension entry: ${absolutePath}`);
    }
  }

  return files.sort();
}

async function copyExtensionFiles(sourceDirectory, destinationDirectory, files) {
  for (const file of files) {
    if (file === 'manifest.json') continue;
    const sourcePath = path.join(sourceDirectory, ...file.split('/'));
    const destinationPath = path.join(destinationDirectory, ...file.split('/'));
    await mkdir(path.dirname(destinationPath), { recursive: true });
    await copyFile(sourcePath, destinationPath);
  }
}

function createChromiumManifest(firefoxManifest) {
  const manifest = {
    ...firefoxManifest,
    background: {
      service_worker: firefoxManifest.background.scripts[0],
      type: firefoxManifest.background.type
    },
    minimum_chrome_version: '122'
  };
  delete manifest.browser_specific_settings;
  return manifest;
}

async function packageTarget(target, manifest, sourceFiles, temporaryDirectory) {
  const packageDirectory = path.join(temporaryDirectory, target);
  await mkdir(packageDirectory, { recursive: true });
  await copyExtensionFiles(extensionSource, packageDirectory, sourceFiles);
  await copyFile(path.join(repositoryRoot, 'LICENSE'), path.join(packageDirectory, 'LICENSE'));
  await writeFile(
    path.join(packageDirectory, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`
  );

  const packageFiles = await listFiles(packageDirectory);
  const temporaryArchive = path.join(temporaryDirectory, `${target}.zip`);
  await execFileAsync('zip', ['-q', '-r', temporaryArchive, ...packageFiles], {
    cwd: packageDirectory
  });
  await mkdir(packagesDirectory, { recursive: true });
  await copyFile(temporaryArchive, path.join(packagesDirectory, `${target}.zip`));
}

async function main() {
  const sourceManifest = JSON.parse(
    await readFile(path.join(extensionSource, 'manifest.json'), 'utf8')
  );
  const sourceFiles = await listFiles(extensionSource);
  const chromiumManifest = createChromiumManifest(sourceManifest);
  const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'zwift-extension-packages-'));

  try {
    await packageTarget('firefox', sourceManifest, sourceFiles, temporaryDirectory);
    await packageTarget('chrome', chromiumManifest, sourceFiles, temporaryDirectory);
    await packageTarget('edge', chromiumManifest, sourceFiles, temporaryDirectory);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }

  console.log(`Created browser packages in ${packagesDirectory}`);
}

main().catch((error) => {
  console.error(`Could not package browser extensions: ${error.message}`);
  process.exitCode = 1;
});
