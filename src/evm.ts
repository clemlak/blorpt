export type Instruction =
  | { op: 'PUSH1'; value: number }
  | { op: 'SSTORE' }
  | { op: 'SLOAD' }
  | { op: 'MSTORE' }
  | { op: 'RETURN' }
  | { op: 'CODECOPY' };

const OPCODES = {
  PUSH1: 0x60,
  SSTORE: 0x55,
  SLOAD: 0x54,
  MSTORE: 0x52,
  RETURN: 0xf3,
  CODECOPY: 0x39,
} as const;

export function push1(value: number): Instruction {
  if (!Number.isInteger(value) || value < 0 || value > 0xff) {
    throw new Error(`PUSH1 only supports integers between 0 and 255. Received ${value}.`);
  }

  return { op: 'PUSH1', value };
}

export function encodeInstructions(instructions: Instruction[]): Uint8Array {
  const bytes: number[] = [];

  for (const instruction of instructions) {
    if (instruction.op === 'PUSH1') {
      bytes.push(OPCODES.PUSH1, instruction.value);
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
