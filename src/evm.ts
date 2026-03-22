export type Instruction =
  | { op: 'PUSH1'; value: number }
  | { op: 'PUSH4'; value: number }
  | { op: 'PUSHLABEL'; label: string }
  | { op: 'LABEL'; name: string }
  | { op: 'STOP' }
  | { op: 'SSTORE' }
  | { op: 'SLOAD' }
  | { op: 'MSTORE' }
  | { op: 'RETURN' }
  | { op: 'CODECOPY' }
  | { op: 'JUMP' }
  | { op: 'JUMPDEST' }
  | { op: 'JUMPI' }
  | { op: 'EQ' }
  | { op: 'LT' }
  | { op: 'CALLDATALOAD' }
  | { op: 'CALLDATASIZE' }
  | { op: 'SHR' };

const OPCODES = {
  PUSH1: 0x60,
  PUSH4: 0x63,
  STOP: 0x00,
  SSTORE: 0x55,
  SLOAD: 0x54,
  MSTORE: 0x52,
  RETURN: 0xf3,
  CODECOPY: 0x39,
  JUMP: 0x56,
  JUMPDEST: 0x5b,
  JUMPI: 0x57,
  EQ: 0x14,
  LT: 0x10,
  CALLDATALOAD: 0x35,
  CALLDATASIZE: 0x36,
  SHR: 0x1c,
} as const;

export function push1(value: number): Instruction {
  if (!Number.isInteger(value) || value < 0 || value > 0xff) {
    throw new Error(`PUSH1 only supports integers between 0 and 255. Received ${value}.`);
  }

  return { op: 'PUSH1', value };
}

export function push4(value: number): Instruction {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
    throw new Error(`PUSH4 only supports integers between 0 and 4294967295. Received ${value}.`);
  }

  return { op: 'PUSH4', value: value >>> 0 };
}

export function pushLabel(label: string): Instruction {
  return { op: 'PUSHLABEL', label };
}

export function label(name: string): Instruction {
  return { op: 'LABEL', name };
}

export function encodeInstructions(instructions: Instruction[]): Uint8Array {
  const labelOffsets = resolveLabelOffsets(instructions);
  const bytes: number[] = [];

  for (const instruction of instructions) {
    if (instruction.op === 'LABEL') {
      continue;
    }

    if (instruction.op === 'PUSH1') {
      bytes.push(OPCODES.PUSH1, instruction.value);
      continue;
    }

    if (instruction.op === 'PUSH4') {
      bytes.push(
        OPCODES.PUSH4,
        (instruction.value >>> 24) & 0xff,
        (instruction.value >>> 16) & 0xff,
        (instruction.value >>> 8) & 0xff,
        instruction.value & 0xff,
      );
      continue;
    }

    if (instruction.op === 'PUSHLABEL') {
      const offset = labelOffsets.get(instruction.label);

      if (offset === undefined) {
        throw new Error(`Unknown label: ${instruction.label}`);
      }

      if (offset < 0 || offset > 0xff) {
        throw new Error(`Label \`${instruction.label}\` is at offset ${offset}, which does not fit in PUSH1.`);
      }

      bytes.push(OPCODES.PUSH1, offset);
      continue;
    }

    bytes.push(OPCODES[instruction.op]);
  }

  return Uint8Array.from(bytes);
}

export function formatInstruction(instruction: Instruction): string {
  if (instruction.op === 'PUSH1') {
    return `PUSH1 0x${formatByte(instruction.value)}`;
  }

  if (instruction.op === 'PUSH4') {
    return `PUSH4 0x${instruction.value.toString(16).padStart(8, '0')}`;
  }

  if (instruction.op === 'PUSHLABEL') {
    return `PUSH1 @${instruction.label}`;
  }

  if (instruction.op === 'LABEL') {
    return `${instruction.name}:`;
  }

  return instruction.op;
}

export function formatBytecode(bytecode: Uint8Array): string {
  return `0x${Array.from(bytecode, formatByte).join('')}`;
}

export function concatBytecode(...chunks: Uint8Array[]): Uint8Array {
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const bytecode = new Uint8Array(totalLength);

  let offset = 0;
  for (const chunk of chunks) {
    bytecode.set(chunk, offset);
    offset += chunk.length;
  }

  return bytecode;
}

function formatByte(byte: number): string {
  return byte.toString(16).padStart(2, '0');
}

function resolveLabelOffsets(instructions: Instruction[]): Map<string, number> {
  const offsets = new Map<string, number>();
  let currentOffset = 0;

  for (const instruction of instructions) {
    if (instruction.op === 'LABEL') {
      if (offsets.has(instruction.name)) {
        throw new Error(`Duplicate label: ${instruction.name}`);
      }

      offsets.set(instruction.name, currentOffset);
      continue;
    }

    currentOffset += instructionSize(instruction);
  }

  return offsets;
}

function instructionSize(instruction: Instruction): number {
  if (instruction.op === 'LABEL') {
    return 0;
  }

  if (instruction.op === 'PUSH1' || instruction.op === 'PUSHLABEL') {
    return 2;
  }

  if (instruction.op === 'PUSH4') {
    return 5;
  }

  return 1;
}
