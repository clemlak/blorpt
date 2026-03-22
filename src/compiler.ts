import type { Expression, FunctionDeclaration, Program, Statement, StorageDeclaration } from './ast';
import { concatBytecode, encodeInstructions, formatBytecode, formatInstruction, push1, type Instruction } from './evm';

type StorageLayout = Map<string, number>;

type AnalyzedProgram = {
  fallbackEntry: FunctionDeclaration;
  storageLayout: StorageLayout;
};

export type CompilationResult = {
  storageSlots: Record<string, number>;
  runtimeInstructions: Instruction[];
  runtimeAssembly: string[];
  runtimeBytecode: string;
  creationInstructions: Instruction[];
  creationAssembly: string[];
  creationBytecode: string;
};

export function compileProgram(program: Program): CompilationResult {
  const analyzedProgram = analyzeProgram(program);
  const runtimeInstructions = lowerFunctionToRuntime(analyzedProgram.fallbackEntry, analyzedProgram.storageLayout);
  const runtimeBytes = encodeInstructions(runtimeInstructions);

  const initializationInstructions = lowerStorageInitializers(program.storageDeclarations, analyzedProgram.storageLayout);
  const creationInstructions = buildCreationInstructions(runtimeBytes.length, initializationInstructions);
  const creationPrefixBytes = encodeInstructions(creationInstructions);
  const creationBytes = concatBytecode(creationPrefixBytes, runtimeBytes);

  return {
    storageSlots: Object.fromEntries(analyzedProgram.storageLayout.entries()),
    runtimeInstructions,
    runtimeAssembly: runtimeInstructions.map(formatInstruction),
    runtimeBytecode: formatBytecode(runtimeBytes),
    creationInstructions,
    creationAssembly: creationInstructions.map(formatInstruction),
    creationBytecode: formatBytecode(creationBytes),
  };
}

function analyzeProgram(program: Program): AnalyzedProgram {
  if (program.functions.length === 0) {
    throw new Error('Contracts must define at least one function.');
  }

  const storageLayout = analyzeStorageDeclarations(program.storageDeclarations);
  const entryFunctions = program.functions.filter((functionDeclaration) => functionDeclaration.isEntry);
  const internalFunctions = program.functions.filter((functionDeclaration) => !functionDeclaration.isEntry);

  if (internalFunctions.length > 0) {
    throw new Error('Regular `fn` declarations are parsed, but only `@entry fn fallback` is compiled right now.');
  }

  if (entryFunctions.length !== 1) {
    throw new Error('Contracts must define exactly one entry function for now.');
  }

  const fallbackEntry = entryFunctions[0];

  if (fallbackEntry.name !== 'fallback') {
    throw new Error('Only `@entry fn fallback` is supported right now.');
  }

  analyzeFunctionBody(fallbackEntry, storageLayout);

  return {
    fallbackEntry,
    storageLayout,
  };
}

function analyzeStorageDeclarations(storageDeclarations: StorageDeclaration[]): StorageLayout {
  const storageLayout: StorageLayout = new Map();
  let nextSlot = 0;

  for (const declaration of storageDeclarations) {
    if (storageLayout.has(declaration.name)) {
      throw new Error(`Storage variable \`${declaration.name}\` is declared more than once.`);
    }

    storageLayout.set(declaration.name, nextSlot);
    nextSlot += 1;
  }

  return storageLayout;
}

function analyzeFunctionBody(functionDeclaration: FunctionDeclaration, storageLayout: StorageLayout): void {
  let returnCount = 0;

  functionDeclaration.statements.forEach((statement, index) => {
    if (statement.type === 'LetStatement') {
      requireStorageSlot(storageLayout, statement.name);
      analyzeExpression(statement.value, storageLayout);
      return;
    }

    returnCount += 1;
    analyzeExpression(statement.value, storageLayout);

    if (index !== functionDeclaration.statements.length - 1) {
      throw new Error('The `return` statement must be the last statement in a function.');
    }
  });

  if (returnCount !== 1) {
    throw new Error('Functions must contain exactly one `return` statement.');
  }
}

function analyzeExpression(expression: Expression, storageLayout: StorageLayout): void {
  if (expression.type === 'IdentifierExpression') {
    requireStorageSlot(storageLayout, expression.name);
  }
}

function lowerStorageInitializers(storageDeclarations: StorageDeclaration[], storageLayout: StorageLayout): Instruction[] {
  const instructions: Instruction[] = [];

  for (const declaration of storageDeclarations) {
    const slot = requireStorageSlot(storageLayout, declaration.name);
    instructions.push(push1(declaration.initialValue), push1(slot), { op: 'SSTORE' });
  }

  return instructions;
}

function lowerFunctionToRuntime(functionDeclaration: FunctionDeclaration, storageLayout: StorageLayout): Instruction[] {
  const instructions: Instruction[] = [];

  for (const statement of functionDeclaration.statements) {
    if (statement.type === 'LetStatement') {
      instructions.push(...lowerExpression(statement.value, storageLayout), push1(requireStorageSlot(storageLayout, statement.name)), {
        op: 'SSTORE',
      });
      continue;
    }

    instructions.push(
      ...lowerExpression(statement.value, storageLayout),
      push1(0x00),
      { op: 'MSTORE' },
      push1(0x20),
      push1(0x00),
      { op: 'RETURN' },
    );
  }

  return instructions;
}

function lowerExpression(expression: Expression, storageLayout: StorageLayout): Instruction[] {
  if (expression.type === 'NumberLiteral') {
    return [push1(expression.value)];
  }

  return [push1(requireStorageSlot(storageLayout, expression.name)), { op: 'SLOAD' }];
}

function buildCreationInstructions(runtimeLength: number, initializationInstructions: Instruction[]): Instruction[] {
  const copySkeleton = [
    push1(runtimeLength),
    push1(0x00),
    push1(0x00),
    { op: 'CODECOPY' } as const,
    push1(runtimeLength),
    push1(0x00),
    { op: 'RETURN' } as const,
  ];

  const runtimeOffset = encodeInstructions(initializationInstructions).length + encodeInstructions(copySkeleton).length;

  return [
    ...initializationInstructions,
    push1(runtimeLength),
    push1(runtimeOffset),
    push1(0x00),
    { op: 'CODECOPY' },
    push1(runtimeLength),
    push1(0x00),
    { op: 'RETURN' },
  ];
}

function requireStorageSlot(storageLayout: StorageLayout, name: string): number {
  const slot = storageLayout.get(name);

  if (slot === undefined) {
    throw new Error(`Unknown storage variable: ${name}`);
  }

  return slot;
}
