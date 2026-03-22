import { readFileSync } from 'node:fs';

import { compileProgram } from './src/compiler';
import { parseProgram } from './src/parser';

const inputPath = process.argv[2];

if (!inputPath) {
  console.error('Usage: bun run index.ts <file.blorpt>');
  process.exit(1);
}

try {
  const source = readFileSync(inputPath, 'utf8');
  const program = parseProgram(source);
  const compilation = compileProgram(program);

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
