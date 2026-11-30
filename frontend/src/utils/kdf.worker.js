import { argon2id } from "@noble/hashes/argon2.js";

self.onmessage = ({ data }) => {
  const { id, password, salt, m, t, p } = data;
  try {
    const result = argon2id(password, salt, { m, t, p, dkLen: 32 });
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
