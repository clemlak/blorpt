import { readFileSync } from 'node:fs';

import { compileProgram } from './src/compiler';
import { parseProgram } from './src/parser';

type OutputFlag = 'creationBytecode' | 'runtimeBytecode' | 'creationAssembly' | 'runtimeAssembly';

const FLAG_MAP: Record<string, OutputFlag> = {
  '-b': 'creationBytecode',
  '--creation-bytecode': 'creationBytecode',
  '-r': 'runtimeBytecode',
  '--runtime-bytecode': 'runtimeBytecode',
  '-a': 'creationAssembly',
  '--creation-assembly': 'creationAssembly',
  '-d': 'runtimeAssembly',
  '--runtime-assembly': 'runtimeAssembly',
};

const { inputPath, selectedOutputs } = parseCommandLine(process.argv.slice(2));

if (!inputPath) {
  printUsage();
  process.exit(1);
}

try {
  const source = readFileSync(inputPath, 'utf8');
  const program = parseProgram(source);
  const compilation = compileProgram(program);

  if (selectedOutputs.length > 0) {
    printSelectedOutputs(compilation, selectedOutputs);
    process.exit(0);
  }

  console.log(`Source: ${inputPath}`);
  console.log('');
  console.log('AST');
  console.log(JSON.stringify(program, null, 2));
  console.log('');
  console.log('Entry selectors');
  console.log(JSON.stringify(compilation.entrySelectors, null, 2));
  console.log('');
  console.log('Storage slots');
  console.log(JSON.stringify(compilation.storageSlots, null, 2));
  console.log('');
  console.log('Runtime assembly');
  console.log(compilation.runtimeAssembly.join('\n'));
  console.log('');
  console.log('Runtime bytecode');
  console.log(compilation.runtimeBytecode);
  console.log('');
  console.log('Creation assembly');
  console.log(compilation.creationAssembly.join('\n'));
  console.log('');
  console.log('Creation bytecode');
  console.log(compilation.creationBytecode);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

function parseCommandLine(args: string[]): { inputPath: string | undefined; selectedOutputs: OutputFlag[] } {
  const selectedOutputs: OutputFlag[] = [];
  let inputPath: string | undefined;

  for (const arg of args) {
    if (arg === '-h' || arg === '--help') {
      printUsage();
      process.exit(0);
    }

    if (arg.startsWith('-')) {
      const outputFlag = FLAG_MAP[arg];

      if (!outputFlag) {
        throw new Error(`Unknown option: ${arg}`);
      }

      if (!selectedOutputs.includes(outputFlag)) {
        selectedOutputs.push(outputFlag);
      }

      continue;
    }

    if (inputPath) {
      throw new Error(`Unexpected extra argument: ${arg}`);
    }

    inputPath = arg;
  }

  return { inputPath, selectedOutputs };
}

function printSelectedOutputs(
  compilation: ReturnType<typeof compileProgram>,
  selectedOutputs: OutputFlag[],
): void {
  const sections = selectedOutputs.map((outputFlag) => {
    switch (outputFlag) {
      case 'creationBytecode':
        return {
          title: 'Creation bytecode',
          content: compilation.creationBytecode,
        };
      case 'runtimeBytecode':
        return {
          title: 'Runtime bytecode',
          content: compilation.runtimeBytecode,
        };
      case 'creationAssembly':
        return {
          title: 'Creation assembly',
          content: compilation.creationAssembly.join('\n'),
        };
      case 'runtimeAssembly':
        return {
          title: 'Runtime assembly',
          content: compilation.runtimeAssembly.join('\n'),
        };
    }
  });

  sections.forEach((section, index) => {
    if (index > 0) {
      console.log('');
    }

    if (sections.length > 1) {
      console.log(section.title);
    }

    console.log(section.content);
  });
}

function printUsage(): void {
  console.error('Usage: bun run index.ts [options] <file.blorpt>');
  console.error('');
  console.error('Options:');
  console.error('  -b, --creation-bytecode Generate and log creation bytecode');
  console.error('  -r, --runtime-bytecode  Generate and log runtime bytecode');
  console.error('  -a, --creation-assembly Generate and log creation assembly');
  console.error('  -d, --runtime-assembly  Generate and log runtime assembly');
  console.error('  -h, --help              Show this help message');
  console.error('');
  console.error('Tip: when using Bun short flags, pass them after `--`, for example:');
  console.error('  bun run index.ts -- -b examples/store-and-return.blorpt');
}
