export interface Step {
  goal: string;
  action: string;
  date: string;
  time: string;
  // JPEG bytes keep the step and its image atomic, even in WebKit stores that reject Blobs.
  photo?: ArrayBuffer;
}

export type Scheduled = Step & { id: number };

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

export async function schedule(value: Step, existingId?: number): Promise<Scheduled> {
  const id = await transact("readwrite", store => existingId === undefined
    ? store.add(value) : store.put({ ...value, id: existingId }));
  return { ...value, id: Number(id) };
}
