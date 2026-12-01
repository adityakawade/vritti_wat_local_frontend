import assert from "node:assert/strict";
import test from "node:test";
import { previewContacts } from "../src/pages/contacts/contactCsv.js";

test("CSV validation distinguishes blank, header-only and invalid headers", () => {
  for (const text of ["", "\uFEFF \r\n", "phone,name\r\n"]) {
    assert.throws(() => previewContacts(text, []), /no contact records/i);
  }
  assert.throws(() => previewContacts("name,mobile\nAda,+12025550189", []), /needs a "phone" column/);
  assert.throws(() => previewContacts("phone,PHONE\n+12025550189,1", []), /unique header/);
  assert.throws(() => previewContacts("phone,\n+12025550189,Ada", []), /missing a header/);
});

test("CSV worker provides distinct errors and retains reviewed rows for batches", async () => {
  let reply;
  globalThis.self = { postMessage: data => { reply = data; } };
  try {
    await import("../src/pages/contacts/contactCsvWorker.js");
    const send = data => self.onmessage({ data });
    await send({ file: { arrayBuffer: async () => { throw new DOMException("Could not access file", "NotReadableError"); } }, phones: [] });
    assert.match(reply.error, /reselect the CSV file/i);
    await send({ file: new Blob([new Uint8Array([0xc3, 0x28])]), phones: [] });
    assert.match(reply.error, /encoding/i);
    await send({ file: new Blob(["\uFEFFphone,name\n+12025550189,Ada\n+12025550189,Ada"]), phones: [] });
    assert.deepEqual([reply.preview.counts.new, reply.preview.counts.repeated], [1, 1]);
    await send({ offset: 1, size: 1 });
    assert.equal(reply.batch[0].kind, "repeated");
    for (const [encoding, bom] of [["utf-16le", [0xff, 0xfe]], ["utf-16be", [0xfe, 0xff]]]) {
      const bytes = Buffer.from("phone,name\r\n+12025550189,Ada\r\n", "utf16le");
      if (encoding === "utf-16be") bytes.swap16();
      await send({ file: new Blob([Uint8Array.from(bom), bytes]), phones: ["+12025550189"] });
      assert.equal(reply.preview.counts.existing, 1, encoding);
    }
    await send({ file: new Blob(["phone\n+12025550189"]), useDatabase: true, organizationId: "demo-vritti" });
    assert.match(reply.error, /saved contacts/i);
  } finally {
    delete globalThis.self;
  }
});
