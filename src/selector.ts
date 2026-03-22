const MASK_64 = (1n << 64n) - 1n;
const RATE_BYTES = 136;

const ROTATION_OFFSETS = [
  [0, 36, 3, 41, 18],
  [1, 44, 10, 45, 2],
  [62, 6, 43, 15, 61],
  [28, 55, 25, 21, 56],
  [27, 20, 39, 8, 14],
] as const;

const ROUND_CONSTANTS = [
  0x0000000000000001n,
  0x0000000000008082n,
  0x800000000000808an,
  0x8000000080008000n,
  0x000000000000808bn,
  0x0000000080000001n,
  0x8000000080008081n,
  0x8000000000008009n,
  0x000000000000008an,
  0x0000000000000088n,
  0x0000000080008009n,
  0x000000008000000an,
  0x000000008000808bn,
  0x800000000000008bn,
  0x8000000000008089n,
  0x8000000000008003n,
  0x8000000000008002n,
  0x8000000000000080n,
  0x000000000000800an,
  0x800000008000000an,
  0x8000000080008081n,
  0x8000000000008080n,
  0x0000000080000001n,
  0x8000000080008008n,
] as const;

export function getEntrySelector(functionName: string): number {
  const signature = `${functionName}()`;
  const hash = keccak256(new TextEncoder().encode(signature));

  return (
    ((hash[0] ?? 0) << 24) |
    ((hash[1] ?? 0) << 16) |
    ((hash[2] ?? 0) << 8) |
    (hash[3] ?? 0)
  ) >>> 0;
}

export function formatSelector(selector: number): string {
  return `0x${selector.toString(16).padStart(8, '0')}`;
}

function keccak256(input: Uint8Array): Uint8Array {
  const state = new Array<bigint>(25).fill(0n);
  let offset = 0;

  while (offset + RATE_BYTES <= input.length) {
    absorbBlock(state, input.subarray(offset, offset + RATE_BYTES));
    keccakF1600(state);
    offset += RATE_BYTES;
  }

  const finalBlock = new Uint8Array(RATE_BYTES);
  finalBlock.set(input.subarray(offset));
  finalBlock[input.length - offset] = 0x01;
  finalBlock[RATE_BYTES - 1] |= 0x80;

  absorbBlock(state, finalBlock);
  keccakF1600(state);

  const output = new Uint8Array(32);
  let outputOffset = 0;
  let laneIndex = 0;

  while (outputOffset < output.length) {
    const lane = state[laneIndex];

    for (let byteIndex = 0; byteIndex < 8 && outputOffset < output.length; byteIndex += 1) {
      output[outputOffset] = Number((lane >> BigInt(byteIndex * 8)) & 0xffn);
      outputOffset += 1;
    }

    laneIndex += 1;
  }

  return output;
}

function absorbBlock(state: bigint[], block: Uint8Array): void {
  for (let laneIndex = 0; laneIndex < RATE_BYTES / 8; laneIndex += 1) {
    state[laneIndex] = (state[laneIndex] ^ loadUint64LE(block, laneIndex * 8)) & MASK_64;
  }
}

function keccakF1600(state: bigint[]): void {
  for (const roundConstant of ROUND_CONSTANTS) {
    const c = new Array<bigint>(5).fill(0n);
    const d = new Array<bigint>(5).fill(0n);
    const b = new Array<bigint>(25).fill(0n);

    for (let x = 0; x < 5; x += 1) {
      c[x] =
        state[x] ^
        state[x + 5] ^
        state[x + 10] ^
        state[x + 15] ^
        state[x + 20];
    }

    for (let x = 0; x < 5; x += 1) {
      d[x] = c[(x + 4) % 5] ^ rotateLeft64(c[(x + 1) % 5], 1);
    }

    for (let x = 0; x < 5; x += 1) {
      for (let y = 0; y < 5; y += 1) {
        state[x + 5 * y] = (state[x + 5 * y] ^ d[x]) & MASK_64;
      }
    }

    for (let x = 0; x < 5; x += 1) {
      for (let y = 0; y < 5; y += 1) {
        const destinationX = y;
        const destinationY = (2 * x + 3 * y) % 5;
        b[destinationX + 5 * destinationY] = rotateLeft64(state[x + 5 * y], ROTATION_OFFSETS[x][y]);
      }
    }

    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        const current = b[x + 5 * y];
        const next = b[((x + 1) % 5) + 5 * y];
        const nextNext = b[((x + 2) % 5) + 5 * y];

        state[x + 5 * y] = (current ^ (((~next) & MASK_64) & nextNext)) & MASK_64;
      }
    }

    state[0] = (state[0] ^ roundConstant) & MASK_64;
  }
}

function rotateLeft64(value: bigint, offset: number): bigint {
  if (offset === 0) {
    return value;
  }

  const shift = BigInt(offset);
  return ((value << shift) | (value >> (64n - shift))) & MASK_64;
}

function loadUint64LE(bytes: Uint8Array, offset: number): bigint {
  let value = 0n;

  for (let byteIndex = 0; byteIndex < 8; byteIndex += 1) {
    value |= BigInt(bytes[offset + byteIndex] ?? 0) << BigInt(byteIndex * 8);
  }

  return value;
}
