import {
  isValidSolanaAddress,
  isValidSolanaSignature,
} from "../shared/wallet/address.js";

let passed = 0;
let failed = 0;

function assert(condition: unknown, message: string): void {
  if (condition) {
    passed += 1;
    console.log(`PASS ${message}`);
    return;
  }
  failed += 1;
  console.error(`FAIL ${message}`);
}

assert(
  isValidSolanaAddress("FxtNfwjqEspDV57cret5fuSxd2evv1cvSWJ1G3RDHSH4"),
  "accepts the ESTR mint address",
);
assert(
  isValidSolanaAddress("4hxgifgE65QDNTNLHB8PBXPYbnyDsyNkBDwdL4EJM1Mm"),
  "accepts the ESTR wallet address",
);
assert(!isValidSolanaAddress("not-a-key"), "rejects a non-base58 address");
assert(!isValidSolanaAddress("2".repeat(32)), "rejects a 32-character string that does not decode to 32 bytes");
assert(!isValidSolanaAddress(""), "rejects an empty address");
assert(
  isValidSolanaSignature("1".repeat(64)),
  "accepts a 64-byte signature of leading 1s",
);
assert(!isValidSolanaSignature("short"), "rejects a short signature");
assert(!isValidSolanaSignature("2".repeat(64)), "rejects a signature that does not decode to 64 bytes");

console.log(`Wallet address tests passed=${passed} failed=${failed}`);
if (failed > 0) process.exitCode = 1;
