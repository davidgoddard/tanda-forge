import { createHash, createHmac, createPublicKey, diffieHellman, generateKeyPairSync } from "node:crypto";

export const createDisplayPairingPeer = () => {
  const { privateKey, publicKey } = generateKeyPairSync("x25519");
  const peerKey = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
  return {
    peerKey,
    derive(hostId: string, invitation: string, commitment: string, hostKey: string) {
      if (createHash("sha256").update(hostKey).digest("hex") !== commitment) {
        throw new Error("Unexpected host key");
      }
      const publicKey = createPublicKey({
        key: Buffer.from("302a300506032b656e032100" + hostKey, "hex"),
        format: "der", type: "spki",
      });
      const shared = diffieHellman({ privateKey, publicKey }).toString("hex");
      const mac = (purpose: string) => createHmac("sha256", shared)
        .update(`${purpose}:${hostId}:${invitation}:${hostKey}:${peerKey}`).digest("hex");
      return {
        code: String(parseInt(mac("code").slice(0, 8), 16) % 10_000).padStart(4, "0"),
        proof: mac("pair"),
        token: mac("token"),
      };
    },
  };
};
