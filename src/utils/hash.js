// djb2: serve para saber se um texto mudou, e não para segurança
export const shortHash = (text) => {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 33 + text.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
};
