import { MAX_MODEL_UPLOAD_BYTES } from '../api/holdSetApi';

/** Esito della validazione client di un file modello prima dell'upload. */
export type GlbFileCheck = { readonly ok: true } | { readonly ok: false; readonly reason: string };

/** Magic number dell'intestazione GLB ("glTF" in little endian). */
const GLB_MAGIC = 0x46546c67;

/** Minimo indispensabile a un file con intestazione GLB e magic valido. */
export interface GlbCandidate {
  readonly name: string;
  readonly size: number;
  /** Restituisce una porzione del file, come Blob.slice. */
  slice(start?: number, end?: number): Blob;
}

/** Verifica estensione, dimensione e magic `glTF` di un file scelto dall'utente. */
export async function checkGlbFile(file: GlbCandidate): Promise<GlbFileCheck> {
  if (!/\.glb$/i.test(file.name)) return { ok: false, reason: 'estensione non supportata: serve un file .glb' };
  if (file.size < 20) return { ok: false, reason: 'file vuoto o troppo piccolo per essere un GLB' };
  if (file.size > MAX_MODEL_UPLOAD_BYTES) return { ok: false, reason: 'file troppo grande (massimo 50 MB)' };
  let header: ArrayBuffer;
  try {
    header = await file.slice(0, 4).arrayBuffer();
  } catch {
    return { ok: false, reason: 'file non leggibile' };
  }
  if (header.byteLength < 4 || new DataView(header).getUint32(0, true) !== GLB_MAGIC) {
    return { ok: false, reason: 'contenuto non riconosciuto come GLB (intestazione glTF assente)' };
  }
  return { ok: true };
}

/** Nome della presa derivato dal file: nome senza estensione. */
export function holdNameFromFile(fileName: string): string {
  return fileName.replace(/\.glb$/i, '');
}
