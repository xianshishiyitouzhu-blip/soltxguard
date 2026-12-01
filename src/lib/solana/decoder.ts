import {
  LAMPORTS_PER_SOL,
  Message,
  PublicKey,
  Transaction,
  VersionedMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import bs58 from "bs58";
import type { AccountPrivilege, DecodedInstruction } from "../types";
import {
  ATA_PROGRAM_ID,
  COMPUTE_BUDGET_PROGRAM_ID,
  MEMO_V1_PROGRAM_ID,
  MEMO_V2_PROGRAM_ID,
  SPL_TOKEN_PROGRAM_ID,
  SQUADS_V3_PROGRAM_ID,
  SQUADS_V4_PROGRAM_ID,
  SYSTEM_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  classifyProgram,
  shortenAddress,
} from "./programs";

export interface LoadedAddressesLike {
  writable?: string[];
  readonly?: string[];
}

export interface DeserializedTransactionInfo {
  versionedTx: VersionedTransaction;
  version: "legacy" | "0";
  feePayer: string | null;
  recentBlockhash: string;
  accountPrivileges: AccountPrivilege[];
  instructions: DecodedInstruction[];
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return Uint8Array.from(Buffer.from(base64, "base64"));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function readU32LE(bytes: Uint8Array, offset: number): number | null {
  if (offset + 4 > bytes.length) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(offset, true);
}

function readU64LE(bytes: Uint8Array, offset: number): bigint | null {
  if (offset + 8 > bytes.length) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getBigUint64(offset, true);
}

function readPubkey(bytes: Uint8Array, offset: number): string | null {
  if (offset + 32 > bytes.length) return null;
  return new PublicKey(bytes.slice(offset, offset + 32)).toBase58();
}

function readRustString(bytes: Uint8Array, offset: number): { value: string; nextOffset: number } | null {
  const len = readU64LE(bytes, offset);
  if (len === null || len > BigInt(1024)) return null;
  const n = Number(len);
  const start = offset + 8;
  if (start + n > bytes.length) return null;
  const value = new TextDecoder().decode(bytes.slice(start, start + n));
  return { value, nextOffset: start + n };
}

function formatSol(lamports: bigint): string {
  const whole = lamports / BigInt(LAMPORTS_PER_SOL);
  const frac = lamports % BigInt(LAMPORTS_PER_SOL);
  if (frac === BigInt(0)) return `${whole} SOL`;
  const fracStr = frac.toString().padStart(9, "0").replace(/0+$/, "");
  return `${whole}.${fracStr} SOL`;
}

function decodeSystemInstruction(
  data: Uint8Array,
  accounts: DecodedInstruction["accounts"]
): Pick<DecodedInstruction, "instructionName" | "summary" | "params" | "accounts"> {
  const opcode = readU32LE(data, 0);
  const tagged = [...accounts];

  switch (opcode) {
    case 0: {
      const lamports = readU64LE(data, 4);
      const space = readU64LE(data, 12);
      const owner = readPubkey(data, 20);
      if (tagged[0]) tagged[0].role = "payer";
      if (tagged[1]) tagged[1].role = "newAccount";
      return {
        instructionName: "CreateAccount",
        summary: `Create account ${shortenAddress(tagged[1]?.pubkey ?? "unknown")} with ${lamports !== null ? formatSol(lamports) : "?"} owned by ${owner ? shortenAddress(owner) : "?"}`,
        params: {
          lamports: lamports !== null ? lamports.toString() : null,
          sol: lamports !== null ? formatSol(lamports) : null,
          space: space !== null ? space.toString() : null,
          owner,
        },
        accounts: tagged,
      };
    }
    case 1: {
      const owner = readPubkey(data, 4);
      if (tagged[0]) tagged[0].role = "targetAccount";
      return {
        instructionName: "Assign",
        summary: `Reassign owner of ${shortenAddress(tagged[0]?.pubkey ?? "unknown")} to ${owner ? shortenAddress(owner) : "unknown"}`,
        params: { newOwner: owner },
        accounts: tagged,
      };
    }
    case 2: {
      const lamports = readU64LE(data, 4);
      if (tagged[0]) tagged[0].role = "from";
      if (tagged[1]) tagged[1].role = "to";
      return {
        instructionName: "Transfer",
        summary: `Transfer ${lamports !== null ? formatSol(lamports) : "?"} from ${shortenAddress(tagged[0]?.pubkey ?? "unknown")} to ${shortenAddress(tagged[1]?.pubkey ?? "unknown")}`,
        params: {
          lamports: lamports !== null ? lamports.toString() : null,
          sol: lamports !== null ? formatSol(lamports) : null,
        },
        accounts: tagged,
      };
    }
    case 3: {
      const base = readPubkey(data, 4);
      const seedRes = readRustString(data, 36);
      const lamports = seedRes ? readU64LE(data, seedRes.nextOffset) : null;
      const owner = seedRes ? readPubkey(data, seedRes.nextOffset + 16) : null;
      if (tagged[0]) tagged[0].role = "payer";
      if (tagged[1]) tagged[1].role = "newAccount";
      return {
        instructionName: "CreateAccountWithSeed",
        summary: `Create seeded account ${shortenAddress(tagged[1]?.pubkey ?? "unknown")} (owner: ${owner ? shortenAddress(owner) : "?"})`,
        params: {
          base,
          seed: seedRes?.value ?? null,
          lamports: lamports !== null ? lamports.toString() : null,
          owner,
        },
        accounts: tagged,
      };
    }
    case 4:
      return {
        instructionName: "AdvanceNonceAccount",
        summary: `Advance durable nonce account ${shortenAddress(tagged[0]?.pubkey ?? "unknown")}`,
        params: {},
        accounts: tagged,
      };
    case 5: {
      const lamports = readU64LE(data, 4);
      return {
        instructionName: "WithdrawNonceAccount",
        summary: `Withdraw ${lamports !== null ? formatSol(lamports) : "?"} from nonce account`,
        params: { lamports: lamports !== null ? lamports.toString() : null },
        accounts: tagged,
      };
    }
    case 6: {
      const newAuthority = readPubkey(data, 4);
      if (tagged[0]) tagged[0].role = "nonceAccount";
      if (tagged[1]) tagged[1].role = "currentAuthority";
      return {
        instructionName: "AuthorizeNonceAccount",
        summary: `Transfer durable nonce authority of ${shortenAddress(tagged[0]?.pubkey ?? "unknown")} to ${newAuthority ? shortenAddress(newAuthority) : "unknown"}`,
        params: { newAuthority },
        accounts: tagged,
      };
    }
    case 10: {
      const base = readPubkey(data, 4);
      const seedRes = readRustString(data, 36);
      const owner = seedRes ? readPubkey(data, seedRes.nextOffset) : null;
      return {
        instructionName: "AssignWithSeed",
        summary: `Reassign seeded account owner to ${owner ? shortenAddress(owner) : "unknown"}`,
        params: { base, seed: seedRes?.value ?? null, newOwner: owner },
        accounts: tagged,
      };
    }
    default:
      return {
        instructionName: opcode !== null ? `SystemInstruction(${opcode})` : "SystemInstruction",
        summary: `Invoke System Program instruction #${opcode ?? "?"}`,
        params: { opcode },
        accounts: tagged,
      };
  }
}

const AUTHORITY_TYPES: Record<number, string> = {
  0: "MintTokens",
  1: "FreezeAccount",
  2: "AccountOwner",
  3: "CloseAccount",
  4: "TransferFeeConfig",
  5: "WithheldWithdraw",
  6: "CloseMint",
  7: "InterestRate",
  8: "PermanentDelegate",
  9: "ConfidentialTransferMint",
  10: "TransferHookProgramId",
  11: "ConfidentialTransferFeeConfig",
  12: "MetadataPointer",
  13: "GroupPointer",
  14: "GroupMemberPointer",
};

function decodeTokenInstruction(
  data: Uint8Array,
  accounts: DecodedInstruction["accounts"],
  isToken2022: boolean
): Pick<DecodedInstruction, "instructionName" | "summary" | "params" | "accounts"> {
  const tag = data.length > 0 ? data[0] : null;
  const tagged = [...accounts];
  const label = isToken2022 ? "Token-2022" : "SPL Token";

  switch (tag) {
    case 3: {
      const amount = readU64LE(data, 1);
      if (tagged[0]) tagged[0].role = "source";
      if (tagged[1]) tagged[1].role = "destination";
      if (tagged[2]) tagged[2].role = "authority";
      return {
        instructionName: "Transfer",
        summary: `${label} Transfer raw amount ${amount !== null ? amount.toString() : "?"} from ${shortenAddress(tagged[0]?.pubkey ?? "unknown")} to ${shortenAddress(tagged[1]?.pubkey ?? "unknown")}`,
        params: { amount: amount !== null ? amount.toString() : null },
        accounts: tagged,
      };
    }
    case 4: {
      const amount = readU64LE(data, 1);
      if (tagged[0]) tagged[0].role = "source";
      if (tagged[1]) tagged[1].role = "delegate";
      if (tagged[2]) tagged[2].role = "owner";
      return {
        instructionName: "Approve",
        summary: `Grant token delegate ${shortenAddress(tagged[1]?.pubkey ?? "unknown")} allowance of ${amount !== null ? amount.toString() : "?"} raw units`,
        params: {
          amount: amount !== null ? amount.toString() : null,
          delegate: tagged[1]?.pubkey ?? null,
        },
        accounts: tagged,
      };
    }
    case 5: {
      if (tagged[0]) tagged[0].role = "source";
      if (tagged[1]) tagged[1].role = "owner";
      return {
        instructionName: "Revoke",
        summary: `Revoke delegate authority on ${shortenAddress(tagged[0]?.pubkey ?? "unknown")}`,
        params: {},
        accounts: tagged,
      };
    }
    case 6: {
      const authorityTypeCode = data.length > 1 ? data[1] : null;
      const hasNewAuthority = data.length > 2 ? data[2] === 1 : false;
      const newAuthority = hasNewAuthority ? readPubkey(data, 3) : null;
      const authorityType =
        authorityTypeCode !== null
          ? AUTHORITY_TYPES[authorityTypeCode] ?? `Type(${authorityTypeCode})`
          : "Unknown";
      if (tagged[0]) tagged[0].role = "targetMintOrAccount";
      if (tagged[1]) tagged[1].role = "currentAuthority";
      return {
        instructionName: "SetAuthority",
        summary: `Change ${authorityType} authority on ${shortenAddress(tagged[0]?.pubkey ?? "unknown")} to ${newAuthority ? shortenAddress(newAuthority) : "NONE (Renounced)"}`,
        params: {
          authorityType,
          hasNewAuthority,
          newAuthority,
        },
        accounts: tagged,
      };
    }
    case 7: {
      const amount = readU64LE(data, 1);
      if (tagged[0]) tagged[0].role = "mint";
      if (tagged[1]) tagged[1].role = "destination";
      if (tagged[2]) tagged[2].role = "mintAuthority";
      return {
        instructionName: "MintTo",
        summary: `Mint ${amount !== null ? amount.toString() : "?"} raw tokens to ${shortenAddress(tagged[1]?.pubkey ?? "unknown")}`,
        params: { amount: amount !== null ? amount.toString() : null },
        accounts: tagged,
      };
    }
    case 8: {
      const amount = readU64LE(data, 1);
      if (tagged[0]) tagged[0].role = "account";
      if (tagged[1]) tagged[1].role = "mint";
      if (tagged[2]) tagged[2].role = "authority";
      return {
        instructionName: "Burn",
        summary: `Burn ${amount !== null ? amount.toString() : "?"} raw tokens from ${shortenAddress(tagged[0]?.pubkey ?? "unknown")}`,
        params: { amount: amount !== null ? amount.toString() : null },
        accounts: tagged,
      };
    }
    case 9: {
      if (tagged[0]) tagged[0].role = "accountToClose";
      if (tagged[1]) tagged[1].role = "solDestination";
      if (tagged[2]) tagged[2].role = "owner";
      return {
        instructionName: "CloseAccount",
        summary: `Close token account ${shortenAddress(tagged[0]?.pubkey ?? "unknown")} and sweep rent SOL to ${shortenAddress(tagged[1]?.pubkey ?? "unknown")}`,
        params: {
          destination: tagged[1]?.pubkey ?? null,
        },
        accounts: tagged,
      };
    }
    case 12: {
      const amount = readU64LE(data, 1);
      const decimals = data.length > 9 ? data[9] : null;
      if (tagged[0]) tagged[0].role = "source";
      if (tagged[1]) tagged[1].role = "mint";
      if (tagged[2]) tagged[2].role = "destination";
      if (tagged[3]) tagged[3].role = "authority";
      return {
        instructionName: "TransferChecked",
        summary: `${label} TransferChecked raw=${amount !== null ? amount.toString() : "?"} (decimals=${decimals ?? "?"}) to ${shortenAddress(tagged[2]?.pubkey ?? "unknown")}`,
        params: {
          amount: amount !== null ? amount.toString() : null,
          decimals,
        },
        accounts: tagged,
      };
    }
    case 13: {
      const amount = readU64LE(data, 1);
      const decimals = data.length > 9 ? data[9] : null;
      if (tagged[0]) tagged[0].role = "source";
      if (tagged[1]) tagged[1].role = "mint";
      if (tagged[2]) tagged[2].role = "delegate";
      if (tagged[3]) tagged[3].role = "owner";
      return {
        instructionName: "ApproveChecked",
        summary: `ApproveChecked delegate ${shortenAddress(tagged[2]?.pubkey ?? "unknown")} for raw=${amount !== null ? amount.toString() : "?"} (decimals=${decimals ?? "?"})`,
        params: {
          amount: amount !== null ? amount.toString() : null,
          decimals,
          delegate: tagged[2]?.pubkey ?? null,
        },
        accounts: tagged,
      };
    }
    case 26:
      return {
        instructionName: "TransferFeeExtension",
        summary: `Configure or invoke Token-2022 TransferFeeExtension`,
        params: { subTag: data.length > 1 ? data[1] : null },
        accounts: tagged,
      };
    case 35:
      return {
        instructionName: "InitializePermanentDelegate",
        summary: `Initialize Token-2022 PermanentDelegate (allows unconditional token burn/transfer by delegate)`,
        params: { delegate: readPubkey(data, 1) },
        accounts: tagged,
      };
    default:
      return {
        instructionName: tag !== null ? `TokenInstruction(${tag})` : "TokenInstruction",
        summary: `Invoke ${label} instruction tag #${tag ?? "?"}`,
        params: { tag },
        accounts: tagged,
      };
  }
}

function decodeComputeBudgetInstruction(
  data: Uint8Array,
  accounts: DecodedInstruction["accounts"]
): Pick<DecodedInstruction, "instructionName" | "summary" | "params" | "accounts"> {
  const tag = data.length > 0 ? data[0] : null;
  if (tag === 2) {
    const units = readU32LE(data, 1);
    return {
      instructionName: "SetComputeUnitLimit",
      summary: `Set compute unit limit to ${units ?? "?"} CU`,
      params: { units },
      accounts,
    };
  }
  if (tag === 3) {
    const microLamports = readU64LE(data, 1);
    return {
      instructionName: "SetComputeUnitPrice",
      summary: `Set priority fee price to ${microLamports !== null ? microLamports.toString() : "?"} micro-lamports/CU`,
      params: { microLamports: microLamports !== null ? microLamports.toString() : null },
      accounts,
    };
  }
  return {
    instructionName: `ComputeBudget(${tag ?? "?"})`,
    summary: `Compute budget instruction #${tag ?? "?"}`,
    params: { tag },
    accounts,
  };
}

function decodeAtaInstruction(
  data: Uint8Array,
  accounts: DecodedInstruction["accounts"]
): Pick<DecodedInstruction, "instructionName" | "summary" | "params" | "accounts"> {
  const tag = data.length === 0 ? 0 : data[0];
  const tagged = [...accounts];
  if (tagged[0]) tagged[0].role = "payer";
  if (tagged[1]) tagged[1].role = "ata";
  if (tagged[2]) tagged[2].role = "walletOwner";
  if (tagged[3]) tagged[3].role = "mint";

  const name = tag === 1 ? "CreateIdempotent" : tag === 2 ? "RecoverNested" : "Create";
  return {
    instructionName: name,
    summary: `${name} Associated Token Account ${shortenAddress(tagged[1]?.pubkey ?? "unknown")} for owner ${shortenAddress(tagged[2]?.pubkey ?? "unknown")}`,
    params: { tag },
    accounts: tagged,
  };
}

function decodeMemoInstruction(
  data: Uint8Array,
  accounts: DecodedInstruction["accounts"]
): Pick<DecodedInstruction, "instructionName" | "summary" | "params" | "accounts"> {
  const memoText = new TextDecoder().decode(data);
  const clipped = memoText.length > 140 ? `${memoText.slice(0, 137)}...` : memoText;
  return {
    instructionName: "Memo",
    summary: `Attach memo: "${clipped}"`,
    params: { memo: memoText },
    accounts,
  };
}

export function decodeInstructionPayload(
  index: number,
  programId: string,
  data: Uint8Array,
  accounts: DecodedInstruction["accounts"],
  meta?: { isInner?: boolean; parentIndex?: number }
): DecodedInstruction {
  const programMeta = classifyProgram(programId);
  const rawDataBase58 = bs58.encode(data);

  let decoded: Pick<DecodedInstruction, "instructionName" | "summary" | "params" | "accounts">;
  if (programId === SYSTEM_PROGRAM_ID) {
    decoded = decodeSystemInstruction(data, accounts);
  } else if (programId === SPL_TOKEN_PROGRAM_ID || programId === TOKEN_2022_PROGRAM_ID) {
    decoded = decodeTokenInstruction(data, accounts, programId === TOKEN_2022_PROGRAM_ID);
  } else if (programId === COMPUTE_BUDGET_PROGRAM_ID) {
    decoded = decodeComputeBudgetInstruction(data, accounts);
  } else if (programId === ATA_PROGRAM_ID) {
    decoded = decodeAtaInstruction(data, accounts);
  } else if (programId === MEMO_V2_PROGRAM_ID || programId === MEMO_V1_PROGRAM_ID) {
    decoded = decodeMemoInstruction(data, accounts);
  } else if (programId === SQUADS_V3_PROGRAM_ID || programId === SQUADS_V4_PROGRAM_ID) {
    const discHex = bytesToHex(data.slice(0, 8));
    decoded = {
      instructionName: "MultisigInstruction",
      summary: `Invoke ${programMeta.name} instruction (discriminator 0x${discHex || "none"})`,
      params: { discriminatorHex: discHex ? `0x${discHex}` : null, dataBytes: data.length },
      accounts,
    };
  } else {
    decoded = {
      instructionName: "OpaqueInstruction",
      summary: `Invoke ${programMeta.name} (${data.length} bytes data)`,
      params: { dataBytes: data.length },
      accounts,
    };
  }

  return {
    index,
    programId,
    programName: programMeta.name,
    programCategory: programMeta.category,
    instructionName: decoded.instructionName,
    summary: decoded.summary,
    accounts: decoded.accounts,
    params: decoded.params,
    rawDataBase58,
    isInner: meta?.isInner,
    parentIndex: meta?.parentIndex,
  };
}

export function deserializeBase64Transaction(
  base64Payload: string,
  loadedAddresses?: LoadedAddressesLike
): DeserializedTransactionInfo {
  const cleaned = base64Payload.trim();
  if (!cleaned) {
    throw new Error("Transaction Base64 payload is empty.");
  }

  const rawBytes = base64ToBytes(cleaned);
  if (rawBytes.length === 0) {
    throw new Error("Invalid Base64 transaction payload.");
  }

  let versionedTx: VersionedTransaction;
  try {
    versionedTx = VersionedTransaction.deserialize(rawBytes);
  } catch {
    try {
      const legacyTx = Transaction.from(rawBytes);
      versionedTx = new VersionedTransaction(legacyTx.compileMessage(), legacyTx.signatures.map((s) => s.signature ?? new Uint8Array(64)));
    } catch {
      try {
        const msg = VersionedMessage.deserialize(rawBytes);
        versionedTx = new VersionedTransaction(msg);
      } catch {
        const legacyMsg = Message.from(rawBytes);
        versionedTx = new VersionedTransaction(legacyMsg);
      }
    }
  }

  const msg = versionedTx.message;
  const version: "legacy" | "0" = msg.version === "legacy" ? "legacy" : "0";
  const staticKeys = msg.staticAccountKeys.map((k) => k.toBase58());
  const writableLoaded = loadedAddresses?.writable ?? [];
  const readonlyLoaded = loadedAddresses?.readonly ?? [];

  const allAccountKeys = [...staticKeys, ...writableLoaded, ...readonlyLoaded];
  const compiledInstructions = msg.compiledInstructions;
  const programIndices = new Set(compiledInstructions.map((ix) => ix.programIdIndex));

  const numStatic = staticKeys.length;
  const accountPrivileges: AccountPrivilege[] = allAccountKeys.map((pubkey, idx) => {
    let isSigner = false;
    let isWritable = false;
    let source: AccountPrivilege["source"] = "static";

    if (idx < numStatic) {
      isSigner = msg.isAccountSigner(idx);
      isWritable = msg.isAccountWritable(idx);
    } else if (idx < numStatic + writableLoaded.length) {
      isWritable = true;
      source = "lookup-writable";
    } else {
      isWritable = false;
      source = "lookup-readonly";
    }

    return {
      pubkey,
      isSigner,
      isWritable,
      isProgram: programIndices.has(idx),
      source,
    };
  });

  const resolveAccountMeta = (accountIndex: number) => {
    const priv = accountPrivileges[accountIndex];
    if (priv) {
      return {
        pubkey: priv.pubkey,
        isSigner: priv.isSigner,
        isWritable: priv.isWritable,
      };
    }
    return {
      pubkey: `LookupAccount#${accountIndex}`,
      isSigner: false,
      isWritable: false,
    };
  };

  const instructions: DecodedInstruction[] = compiledInstructions.map((ix, idx) => {
    const programId = allAccountKeys[ix.programIdIndex] ?? `LookupProgram#${ix.programIdIndex}`;
    const accounts = ix.accountKeyIndexes.map((accIdx) => resolveAccountMeta(accIdx));
    return decodeInstructionPayload(idx, programId, ix.data, accounts);
  });

  return {
    versionedTx,
    version,
    feePayer: staticKeys[0] ?? null,
    recentBlockhash: msg.recentBlockhash,
    accountPrivileges,
    instructions,
  };
}
