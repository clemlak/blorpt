import type { Expression, FunctionDeclaration, Program, Statement, StorageDeclaration } from './ast';
import {
  concatBytecode,
  encodeInstructions,
  formatBytecode,
  formatInstruction,
  label,
  push1,
  pushLabel,
  type Instruction,
} from './evm';

type StorageLayout = Map<string, number>;
type FunctionTable = Map<string, FunctionDeclaration>;

type AnalyzedProgram = {
  fallbackEntry: FunctionDeclaration;
  internalFunctions: FunctionDeclaration[];
  functionTable: FunctionTable;
  storageLayout: StorageLayout;
};

type LoweringContext = {
  functionTable: FunctionTable;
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
  const runtimeInstructions = lowerProgramToRuntime(analyzedProgram);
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
  const functionTable = analyzeFunctions(program.functions, storageLayout);

  if (entryFunctions.length !== 1) {
    throw new Error('Contracts must define exactly one entry function for now.');
  }

  const fallbackEntry = entryFunctions[0];

  if (fallbackEntry.name !== 'fallback') {
    throw new Error('Only `@entry fn fallback` is supported right now.');
  }

  return {
    fallbackEntry,
    internalFunctions,
    functionTable,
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

function analyzeFunctions(functions: FunctionDeclaration[], storageLayout: StorageLayout): FunctionTable {
  const functionTable: FunctionTable = new Map();

  for (const functionDeclaration of functions) {
    if (functionTable.has(functionDeclaration.name)) {
      throw new Error(`Function \`${functionDeclaration.name}\` is declared more than once.`);
    }

    if (storageLayout.has(functionDeclaration.name)) {
      throw new Error(`Function \`${functionDeclaration.name}\` conflicts with a storage variable of the same name.`);
    }

    functionTable.set(functionDeclaration.name, functionDeclaration);
  }

  for (const functionDeclaration of functions) {
    analyzeFunctionBody(functionDeclaration, storageLayout, functionTable);
  }

  return functionTable;
}

function analyzeFunctionBody(
  functionDeclaration: FunctionDeclaration,
  storageLayout: StorageLayout,
  functionTable: FunctionTable,
): void {
  let terminalStatementCount = 0;

  functionDeclaration.statements.forEach((statement, index) => {
    if (statement.type === 'LetStatement') {
      requireStorageSlot(storageLayout, statement.name);
      analyzeExpression(statement.value, storageLayout, functionDeclaration.name);
      return;
    }

    terminalStatementCount += 1;

    if (statement.type === 'ReturnStatement') {
      analyzeExpression(statement.value, storageLayout, functionDeclaration.name);
    } else {
      analyzeGotoTarget(statement.target, functionTable);
    }

    if (index !== functionDeclaration.statements.length - 1) {
      throw new Error('A terminal statement (`return` or `goto`) must be the last statement in a function.');
    }
  });

  if (terminalStatementCount !== 1) {
    throw new Error('Functions must contain exactly one terminal statement: either `return` or `goto`.');
  }
}

function analyzeExpression(
  expression: Expression,
  storageLayout: StorageLayout,
  functionName: string,
): void {
  if (expression.type !== 'IdentifierExpression') {
    return;
  }

  const storageSlot = storageLayout.get(expression.name);
  if (storageSlot !== undefined) {
    return;
  }

  throw new Error(`Unknown identifier \`${expression.name}\` in function \`${functionName}\`.`);
}

function analyzeGotoTarget(targetName: string, functionTable: FunctionTable): void {
  const targetFunction = functionTable.get(targetName);

  if (!targetFunction) {
    throw new Error(`Unknown function \`${targetName}\` in goto statement.`);
  }

  if (targetFunction.isEntry) {
    throw new Error(`Entry function \`${targetName}\` cannot be the target of a goto statement.`);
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

function lowerProgramToRuntime(program: AnalyzedProgram): Instruction[] {
  const loweringContext: LoweringContext = {
    functionTable: program.functionTable,
    storageLayout: program.storageLayout,
  };

  const instructions = lowerFunctionStatements(program.fallbackEntry, loweringContext);

  for (const functionDeclaration of program.internalFunctions) {
    instructions.push(label(getFunctionLabel(functionDeclaration.name)));
    instructions.push({ op: 'JUMPDEST' });
    instructions.push(...lowerFunctionStatements(functionDeclaration, loweringContext));
  }

  return instructions;
}

function lowerFunctionStatements(functionDeclaration: FunctionDeclaration, loweringContext: LoweringContext): Instruction[] {
  const instructions: Instruction[] = [];

  for (const statement of functionDeclaration.statements) {
    if (statement.type === 'LetStatement') {
      instructions.push(
        ...lowerExpression(statement.value, loweringContext),
        push1(requireStorageSlot(loweringContext.storageLayout, statement.name)),
        { op: 'SSTORE' },
      );
      continue;
    }

    if (statement.type === 'ReturnStatement') {
      instructions.push(...lowerReturnStatement(statement.value, loweringContext));
      continue;
    }

    instructions.push(...lowerGotoStatement(statement.target, loweringContext));
  }

  return instructions;
}

function lowerReturnStatement(expression: Expression, loweringContext: LoweringContext): Instruction[] {
  return [
    ...lowerExpression(expression, loweringContext),
    push1(0x00),
    { op: 'MSTORE' },
    push1(0x20),
    push1(0x00),
    { op: 'RETURN' },
  ];
}

function lowerExpression(expression: Expression, loweringContext: LoweringContext): Instruction[] {
  if (expression.type === 'NumberLiteral') {
    return [push1(expression.value)];
  }

  const storageSlot = loweringContext.storageLayout.get(expression.name);
  if (storageSlot !== undefined) {
    return [push1(storageSlot), { op: 'SLOAD' }];
  }

  throw new Error(`Unknown storage variable \`${expression.name}\`.`);
}

function lowerGotoStatement(targetName: string, loweringContext: LoweringContext): Instruction[] {
  const targetFunction = loweringContext.functionTable.get(targetName);

  if (!targetFunction || targetFunction.isEntry) {
    throw new Error(`Unknown internal function \`${targetName}\`.`);
  }

  return [pushLabel(getFunctionLabel(targetFunction.name)), { op: 'JUMP' }];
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

function getFunctionLabel(functionName: string): string {
  return `function_${functionName}`;
}
