import { readFile, writeFile } from 'node:fs/promises';
import { watch } from 'chokidar';
import * as prettier from 'prettier';

const ignorePath = ['.gitignore', '.prettierignore'];

async function formatFile(filepath) {
  try {
    const { ignored, inferredParser } = await prettier.getFileInfo(filepath, {
      ignorePath,
      withNodeModules: false,
    });
    if (ignored || !inferredParser) return;

    const source = await readFile(filepath, 'utf8');
    const config = await prettier.resolveConfig(filepath, {
      editorconfig: true,
      useCache: false,
    });
    const formatted = await prettier.format(source, { ...config, filepath });

    if (formatted !== source && (await readFile(filepath, 'utf8')) === source) {
      await writeFile(filepath, formatted);
      console.log(`Formatted ${filepath}`);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error(`Could not format ${filepath}: ${error.message}`);
    }
  }
}

const watcher = watch('.', {
  ignored: [
    /(^|[\\/])(?:node_modules|\.git|\.agents|\.codex|\.aws|\.next|out|dist|coverage)(?:[\\/]|$)/,
  ],
  followSymlinks: false,
  ignoreInitial: true,
  usePolling: true,
  interval: 250,
  awaitWriteFinish: { stabilityThreshold: 200, pollInterval: 50 },
});

watcher
  .on('add', formatFile)
  .on('change', formatFile)
  .on('ready', () =>
    console.log('Watching for changes to format with Prettier'),
  )
  .on('error', (error) => {
    console.error(error);
    process.exitCode = 1;
    void watcher.close();
  });
