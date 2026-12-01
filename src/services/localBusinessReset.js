const prefix = "campaign-platform-demo-";
const resetKey = prefix + "local-business-reset-v1";
const businessKey = new RegExp("^" + prefix +
  "(?:contacts|contact-(?:metadata|audience|db-ready)|campaigns(?:-relationships(?:-v2)?|-template-usage)?|segments|templates|template-(?:activity|seed-date|media)|inbox|dashboard|archive|drafts)(?::.*)?$");
const contactDatabase = name => name === prefix + "contacts" || name?.startsWith(prefix + "contacts:");

export async function resetLocalBusinessData(storage, database, session) {
  if (storage.getItem(resetKey) === "done") return;
  const keys = source => Array.from({ length: source?.length ?? 0 }, (_, index) => source.key(index));
  const localKeys = keys(storage);
  const databases = await database.databases?.() ?? [];
  const names = new Set([prefix + "contacts", prefix + "template-media", prefix + "campaign-snapshots"]);
  for (const { name } of databases) if (contactDatabase(name)) names.add(name);
  for (const key of localKeys) {
    if (contactDatabase(key)) names.add(key);
    if (key?.startsWith(prefix + "contact-db-ready:")) {
      names.add(key.replace(prefix + "contact-db-ready:", prefix + "contacts:"));
    }
  }
  await Promise.all([...names].map(name => new Promise((resolve, reject) => {
    const request = database.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error("Close other Vritti WAT tabs and refresh to finish the local reset."));
  })));
  for (const source of [storage, session]) {
    for (const key of keys(source)) if (businessKey.test(key)) source.removeItem(key);
  }
  storage.setItem(resetKey, "done");
}
