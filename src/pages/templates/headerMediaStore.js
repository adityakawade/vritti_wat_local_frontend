async function mediaStore(mode, operation) {
    const database = await new Promise((resolve, reject)=>{
        const request = indexedDB.open('campaign-platform-demo-template-media', 1);
        request.onupgradeneeded = ()=>request.result.createObjectStore('files');
        request.onsuccess = ()=>resolve(request.result);
        request.onerror = ()=>reject(request.error);
    });
    try {
        return await new Promise((resolve, reject)=>{
            const transaction = database.transaction('files', mode);
            const request = operation(transaction.objectStore('files'));
            transaction.oncomplete = ()=>resolve(request.result);
            transaction.onabort = ()=>reject(transaction.error ?? Error('Browser media storage was interrupted.'));
        });
    } finally{
        database.close();
    }
}
export async function storeMedia(file, organizationId, id = Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(36)).join('-')) {
    await mediaStore('readwrite', (store)=>store.put(file, organizationId ? [organizationId, id] : id));
    return {
        id,
        ...(organizationId && { organizationId }),
        name: file.name,
        mime: file.type,
        size: file.size
    };
}
export function readMedia(id, organizationId) {
    return mediaStore('readonly', store => store.get(organizationId ? [organizationId, id] : id));
}
