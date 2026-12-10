import {
  createHash, createHmac, createPublicKey, diffieHellman,
  generateKeyPairSync, randomBytes, randomInt, timingSafeEqual, type KeyObject,
} from "node:crypto";

const invitationMs = 120_000;
const guestMs = 12 * 60 * 60 * 1000;
const maxDisplays = 32;
const hex = (value: string, length: number) => value.length === length && /^[a-f0-9]+$/.test(value);
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const mac = (key: string, value: string) => createHmac("sha256", key).update(value).digest("hex");
const matches = (left: string, right: string) =>
  left.length === right.length && timingSafeEqual(Buffer.from(left), Buffer.from(right));

const x25519Prefix = "302a300506032b656e032100";
type Invitation = {
  id: string; expires: number; privateKey: KeyObject; publicKey: string;
  peers: Map<string, PairingPeer>; selected?: PairingPeer;
  failures: number; remember?: boolean;
};
type PairingPeer = { token: string; code: string; proof: string };
type Receipt = { invite: Invitation; proof: string; remember: boolean };

export class RemoteDisplayPairing {
  private invite?: Invitation;
  private receipt?: Receipt;
  private remembered = new Map<string, string>();
  private guests = new Map<string, { token: string; expires: number }>();
  private browserInvites = new Map<string, number>();
  private browserCode?: { code: string; invitation: string; failures: number };
  hostId = "";
  private persist: (json: string) => void = () => {};

  load(legacyToken: string, saved: string | null, persist: (json: string) => void) {
    this.clearSession();
    this.hostId = digest("tanda-display-host:" + legacyToken);
    this.persist = persist;
    this.remembered.clear();
    try {
      const tokens: unknown = JSON.parse(saved ?? "[]");
      if (!Array.isArray(tokens)) return;
      for (const token of tokens.slice(0, maxDisplays)) {
        if (typeof token === "string" && hex(token, 64)) this.remembered.set(digest(token), token);
      }
    } catch {
      // Invalid stored data leaves the legacy connection available.
    }
  }

  clearSession() {
    this.invite = undefined;
    this.receipt = undefined;
    this.guests.clear();
    this.browserInvites.clear();
    this.browserCode = undefined;
  }

  start() {
    this.receipt = undefined;
    const { publicKey, privateKey } = generateKeyPairSync("x25519");
    this.invite = {
      id: randomBytes(24).toString("hex"), expires: Date.now() + invitationMs,
      privateKey, publicKey: publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex"),
      failures: 0, peers: new Map(),
    };
  }

  status() {
    if (this.receipt && this.receipt.invite.expires > Date.now()) return "paired";
    return this.invitation ? "waiting" : "idle";
  }

  get invitation() {
    return this.invite && this.invite.expires > Date.now() ? this.invite.id : undefined;
  }

  get commitment() {
    return this.invitation && this.invite ? digest(this.invite.publicKey) : undefined;
  }

  inviteBrowser() {
    for (const [id, expires] of this.browserInvites) {
      if (expires <= Date.now()) this.browserInvites.delete(id);
    }
    if (this.browserInvites.size >= 16) throw new Error("Too many pending display links");
    const id = randomBytes(32).toString("hex");
    this.browserInvites.set(digest(id), Date.now() + 5 * 60_000);
    return id;
  }

  inviteBrowserWithCode() {
    const invitation = this.inviteBrowser();
    const code = String(randomInt(10_000)).padStart(4, "0");
    this.browserCode = { code, invitation, failures: 0 };
    return { code, invitation };
  }

  acceptBrowserCode(code: string) {
    const active = this.browserCode;
    if (!active || !/^\d{4}$/.test(code)) return null;
    if (!matches(code, active.code)) {
      if (++active.failures >= 5) this.browserCode = undefined;
      return null;
    }
    return this.acceptBrowser(active.invitation);
  }

  acceptBrowser(invitation: string) {
    if (!hex(invitation, 64)) return null;
    const id = digest(invitation);
    const expires = this.browserInvites.get(id);
    if (!expires || expires <= Date.now()) return null;
    const token = randomBytes(32).toString("hex");
    if (!this.addGuest(token)) return null;
    this.browserInvites.delete(id);
    if (this.browserCode?.invitation === invitation) this.browserCode = undefined;
    return token;
  }

  private addGuest(token: string) {
    for (const [key, guest] of this.guests) {
      if (guest.expires <= Date.now()) this.guests.delete(key);
    }
    if (this.guests.size >= maxDisplays) return false;
    this.guests.set(digest(token), { token, expires: Date.now() + guestMs });
    return true;
  }

  exchange(id: string, key: string) {
    const invite = this.invite;
    if (this.invitation !== id || !invite || !hex(key, 64)) return null;
    if (invite.peers.has(key)) return invite.publicKey;
    if (invite.selected || invite.peers.size >= 16) return null;
    try {
      const publicKey = createPublicKey({ key: Buffer.from(x25519Prefix + key, "hex"), format: "der", type: "spki" });
      const secret = diffieHellman({ privateKey: invite.privateKey, publicKey }).toString("hex");
      const context = `:${this.hostId}:${id}:${invite.publicKey}:${key}`;
      invite.peers.set(key, {
        token: mac(secret, "token" + context), proof: mac(secret, "pair" + context),
        code: String(Number.parseInt(mac(secret, "code" + context).slice(0, 8), 16) % 10_000).padStart(4, "0"),
      });
      return invite.publicKey;
    } catch {
      return null;
    }
  }

  submit(code: string, remember: boolean) {
    const invite = this.invite;
    if (!this.invitation || !invite?.peers.size) throw new Error("Display pairing is not ready");
    if (invite.selected) throw new Error("Display pairing has already been confirmed");
    const matching = /^\d{4}$/.test(code)
      ? [...invite.peers.values()].filter((peer) => matches(code, peer.code)) : [];
    if (matching.length !== 1) {
      if (++invite.failures >= 3) this.invite = undefined;
      throw new Error("Invalid display pairing code");
    }
    invite.selected = matching[0];
    invite.remember = remember;
  }

  complete(id: string, proof: string) {
    const cached = this.receipt;
    const invite = cached?.invite.id === id ? cached.invite : this.invite;
    if (!invite?.selected || invite.remember === undefined || invite.id !== id ||
        invite.expires <= Date.now() || !hex(proof, 64) || !matches(proof, invite.selected.proof)) return null;
    if (cached?.invite === invite) return { proof: cached.proof, remember: cached.remember };
    const { token } = invite.selected;
    const remember = invite.remember === true;
    if (remember) {
      const updated = new Map(this.remembered);
      updated.set(digest(token), token);
      while (updated.size > maxDisplays) updated.delete(updated.keys().next().value!);
      this.persist(JSON.stringify([...updated.values()]));
      this.remembered = updated;
    } else if (!this.addGuest(token)) return null;
    const confirmation = mac(token, `accepted:${remember ? 1 : 0}`);
    this.receipt = { invite, proof: confirmation, remember };
    this.invite = undefined;
    return { proof: confirmation, remember };
  }

  private getToken(id: string) {
    const guest = this.guests.get(id);
    return this.remembered.get(id) ?? (guest && guest.expires > Date.now() ? guest.token : undefined);
  }

  authenticate(token: string) {
    return hex(token, 64) && this.getToken(digest(token)) !== undefined;
  }

  proveHost(id: string, nonce: string) {
    if (!hex(id, 64) || !hex(nonce, 48)) return null;
    const token = this.getToken(id);
    return token ? mac(token, `host:${this.hostId}:${nonce}`) : null;
  }

  revokeAll() {
    this.persist("[]");
    this.remembered.clear();
    this.clearSession();
  }
}
