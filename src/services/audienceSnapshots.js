const databaseName = "campaign-platform-demo-campaign-snapshots";

async function access(storeName, mode, operation) {
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("campaigns");
      request.result.createObjectStore("segments");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = operation(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export const writeAudienceSnapshot = (store, organizationId, id, value) =>
  access(store, "readwrite", records => records.put(value, [organizationId, id]));

export const readAudienceSnapshot = (store, organizationId, id) =>
  access(store, "readonly", records => records.get([organizationId, id]));
