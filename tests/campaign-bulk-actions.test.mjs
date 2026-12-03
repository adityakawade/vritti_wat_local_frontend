import assert from "node:assert/strict";
import test from "node:test";
import * as selection from "../src/pages/campaigns/campaignSelection.js";
import { changeArchive, deleteArchivedRecords } from "../src/services/archiveRepository.js";
import { loadCampaigns, saveCampaigns } from "../src/services/demoCampaigns.js";

const row = id => ({ campaign: { id } });
test("page toggles merge into the full selection and describe hidden selected rows", () => {
  const start = new Set(["first"]);
  const selected = selection.toggleCampaignSelection(start, [row("second"), row("third")], true);
  assert.deepEqual([...start], ["first"]);
  assert.deepEqual([...selection.toggleCampaignSelection(selected, [row("second")], false)], ["first", "third"]);
  assert.deepEqual(selection.campaignSelectionCounts(selected, [row("second"), row("third")], [row("second")]),
    { onPage: 1, outsidePage: 1, filteredOut: 1 });
});

test("bulk lifecycle reports eligibility, organization conflicts and failed storage batches", async () => {
  const store = new Map();
  let failWrite = false;
  globalThis.localStorage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key,value) => {
      if (failWrite && key === "campaign-platform-demo-campaigns") throw Error("quota");
      store.set(key,value);
    },
    removeItem: key => store.delete(key),
  };
  const scope = {organizationId:"a"};
  try {
    const records = Array.from({length:1001},(_,i)=>({id:"c"+i,organizationId:"a",status:"completed"}));
    records.push({id:"live",organizationId:"a",status:"queued"},{id:"foreign",organizationId:"b",status:"completed"});
    saveCampaigns(records);
    const failures = new Map();
    const onFailure = (id, reason) => failures.set(id,reason);
    const targets = records.map(({id})=>({id, archivedAt:null}));
    const result = await changeArchive("Campaigns",targets,scope,false,count=> { failWrite = count === 500; },onFailure);
    assert.equal(result.successful.length,501);
    assert.equal(result.failed.length,502);
    assert.match(failures.get("c500"), /could not be saved/i);
    assert.match(failures.get("live"), /only completed/i);
    assert.match(failures.get("foreign"), /unavailable/i);
    assert.equal(loadCampaigns().filter(campaign=>campaign.archivedAt).length,501);
    const deletion = await deleteArchivedRecords("Campaigns",[{id:"c500",archivedAt:null},{id:"live",archivedAt:null}],scope,undefined,onFailure);
    assert.deepEqual(deletion,{successful:["c500"],failed:["live"]});
    assert.ok(loadCampaigns().find(campaign=>campaign.id==="c500").deletedAt);
    assert.equal(loadCampaigns().find(campaign=>campaign.id==="live").status,"queued");
  } finally { delete globalThis.localStorage; }
});
