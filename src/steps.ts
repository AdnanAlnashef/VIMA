export interface Step {
  goal: string;
  action: string;
  date: string;
  time: string;
  // JPEG bytes keep the step and its image atomic, even in WebKit stores that reject Blobs.
  photo?: ArrayBuffer;
  dream?: string;
  goalProgress?: number;
}

export type Scheduled = Step & { id: number; completedAt?: string };

// Use the calendar the person sees, even when the UTC date is different.
export function localDay(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")].join("-");
}

function transact<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open("vima", 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore("steps", { keyPath: "id", autoIncrement: true });
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("steps", mode);
        const request = operation(tx.objectStore("steps"));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export function loadSteps(): Promise<Scheduled[]> {
  return transact("readonly", store => store.getAll());
}

// Read and patch in one transaction so another window's newer fields survive.
async function updateStep(id: number, patch: (current: Scheduled) => Scheduled) {
  let updated: Scheduled | undefined;
  await transact("readwrite", store => {
    const read = store.get(id);
    read.onsuccess = () => {
      if (!read.result) return store.transaction.abort();
      updated = patch(read.result);
      store.put(updated);
    };
    return read;
  });
  if (!updated) throw Error("Missing step");
  return updated;
}

export function setCompletion(id: number, done: boolean) {
  const now = new Date().toISOString();
  return updateStep(id, current => ({
    ...current, completedAt: done ? current.completedAt ?? now : undefined,
  }));
}

export async function schedule(value: Step, existingId?: number): Promise<Scheduled> {
  if (existingId !== undefined) {
    return updateStep(existingId, current => ({ ...value, id: existingId, completedAt: current.completedAt }));
  }
  const id = await transact("readwrite", store => store.add(value));
  return { ...value, id: Number(id) };
}
