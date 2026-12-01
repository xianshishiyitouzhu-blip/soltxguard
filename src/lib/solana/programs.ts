import type { DecodedInstruction } from "../types";

export interface ProgramMeta {
  name: string;
  category: DecodedInstruction["programCategory"];
  trustedNative: boolean;
}

export const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";
export const SPL_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const COMPUTE_BUDGET_PROGRAM_ID = "ComputeBudget111111111111111111111111111111";
export const ATA_PROGRAM_ID = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
export const MEMO_V2_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
export const MEMO_V1_PROGRAM_ID = "Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo";
export const SQUADS_V3_PROGRAM_ID = "SMPLecH534NA9acpos4G6x7uf3LWbCAwZQE9e8ZekMu";
export const SQUADS_V4_PROGRAM_ID = "SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf";
export const JUPITER_V6_PROGRAM_ID = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";
export const ADDRESS_LOOKUP_TABLE_PROGRAM_ID = "AddressLookupTab1e1111111111111111111111111";

export const KNOWN_PROGRAMS: Record<string, ProgramMeta> = {
  [SYSTEM_PROGRAM_ID]: {
    name: "System Program",
    category: "system",
    trustedNative: true,
  },
  [SPL_TOKEN_PROGRAM_ID]: {
    name: "SPL Token Program",
    category: "token",
    trustedNative: true,
  },
  [TOKEN_2022_PROGRAM_ID]: {
    name: "SPL Token-2022 Program",
    category: "token",
    trustedNative: true,
  },
  [COMPUTE_BUDGET_PROGRAM_ID]: {
    name: "Compute Budget Program",
    category: "compute",
    trustedNative: true,
  },
  [ATA_PROGRAM_ID]: {
    name: "Associated Token Account Program",
    category: "ata",
    trustedNative: true,
  },
  [MEMO_V2_PROGRAM_ID]: {
    name: "SPL Memo Program (v2)",
    category: "memo",
    trustedNative: true,
  },
  [MEMO_V1_PROGRAM_ID]: {
    name: "SPL Memo Program (v1)",
    category: "memo",
    trustedNative: true,
  },
  [SQUADS_V3_PROGRAM_ID]: {
    name: "Squads Multisig v3",
    category: "multisig",
    trustedNative: false,
  },
  [SQUADS_V4_PROGRAM_ID]: {
    name: "Squads Multisig v4",
    category: "multisig",
    trustedNative: false,
  },
  [JUPITER_V6_PROGRAM_ID]: {
    name: "Jupiter Aggregator v6",
    category: "defi",
    trustedNative: false,
  },
  [ADDRESS_LOOKUP_TABLE_PROGRAM_ID]: {
    name: "Address Lookup Table Program",
    category: "system",
    trustedNative: true,
  },
};

export function classifyProgram(programId: string): ProgramMeta {
  return (
    KNOWN_PROGRAMS[programId] ?? {
      name: `Unknown Program (${shortenAddress(programId)})`,
      category: "unknown",
      trustedNative: false,
    }
  );
}

export function shortenAddress(address: string, chars = 4): string {
  if (address.length <= chars * 2 + 3) {
    return address;
  }
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}
