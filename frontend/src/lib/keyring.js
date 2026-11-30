// Holds the unlocked private key in memory only (never written to storage).
// A page refresh clears it, and the dashboard asks for the password again.
let secretKey = null;
const listeners = new Set();

export const getSecretKey = () => secretKey;
export const setSecretKey = (key) => {
  secretKey = key;
  listeners.forEach((fn) => fn(key));
};
export const clearSecretKey = () => {
  if (secretKey) secretKey.fill(0);
  setSecretKey(null);
};
export const subscribeKeyring = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
