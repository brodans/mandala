import crypto from "crypto";

function randomInt(max: number): number {
  return crypto.randomInt(0, max);
}

export const hasher = (() => {
  let password: string | null = null;
  return {
    hashCodeSalted(salt: string): string {
      if (!password) {
        password = randomizer.getRandomString(128);
      }
      return crypto.createHash("sha3-512")
        .update(password)
        .update(crypto.createHash("sha3-512").update(salt, "utf8").digest("hex"))
        .digest("hex");
    }
  };
})();

export const randomizer = (() => {
  const charCodeLettersOnly = (r: number) => 65 <= r && r <= 90;
  const charCodeAllPrintableChars = (r: number) =>
    r === 45 || (47 <= r && r <= 57) || (64 <= r && r <= 90) || (97 <= r && r <= 122);

  return {
    getRandomString(length: number, lettersOnly = false): string {
      const charCodeCondition = lettersOnly ? charCodeLettersOnly : charCodeAllPrintableChars;
      let out = "";
      while (out.length < length) {
        const arr = new Uint16Array(length);
        crypto.webcrypto.getRandomValues(arr);
        for (let i = 0; i < arr.length && out.length < length; i++) {
          const r = arr[i] % 128;
          if (charCodeCondition(r)) out += String.fromCharCode(r);
        }
      }
      return out.substring(0, length);
    }
  };
})();

/*
    cyrb53 (c) 2018 bryc (github.com/bryc)
    Public domain. Attribution appreciated.
*/
export const cyrb53 = function (str: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0, ch; i < str.length; i++) {
    ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
};
