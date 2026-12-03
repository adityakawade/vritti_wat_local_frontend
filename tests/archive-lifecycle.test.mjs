import assert from "node:assert/strict";
import test from "node:test";
import * as archive from "../src/services/archiveRepository.js";
import * as templates from "../src/services/demoTemplates.js";
import { saveCampaigns, loadCampaigns } from "../src/services/demoCampaigns.js";

test("contacts cannot be deleted through the lifecycle service", async () => {
  await assert.rejects(async () => archive.deleteArchivedRecords("Contacts", [{id:"contact"}], {organizationId:"a"}), /Contacts cannot be deleted/);
});

test("template lifecycle protects dependencies, ownership and history with partial results", async () => {
  const storage = new Map();
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key,value) => storage.set(key,value) };
  try {
    const settings = {organizationId:"a"};
    const records = [
      {id:"free",organizationId:"a",status:"approved",body:"Original",headerContent:{media:{id:"blob"}}},
      {id:"used",organizationId:"a",status:"approved"},
      {id:"foreign",organizationId:"b",status:"approved"},
    ];
    templates.saveTemplates(records);
    saveCampaigns([{id:"queue",organizationId:"a",templateId:"used",status:"queued"}]);
    const targets = records.map(({id}) => ({id}));
    assert.deepEqual(await archive.changeArchive("Templates",targets,settings,false), {successful:["free"],failed:["used","foreign"]});
    const archived = templates.loadTemplates()[0];
    assert.equal(templates.activeTemplatesForOrganization(templates.loadTemplates(),"a").length,1);
    assert.equal(archived.status,"approved");
    assert.deepEqual(archived.headerContent,records[0].headerContent);
    await archive.changeArchive("Templates",[{id:"free",archivedAt:archived.archivedAt}],settings,true);
    assert.deepEqual(templates.loadTemplates()[0],records[0]);
    await archive.changeArchive("Templates",[{id:"free"}],settings,false);
    const again=templates.loadTemplates()[0];
    assert.deepEqual(await archive.deleteArchivedRecords("Templates",[{id:"free",archivedAt:again.archivedAt}],settings),
      {successful:["free"],failed:[]});
    assert.ok(templates.loadTemplates()[0].deletedAt);
    assert.equal(templates.loadTemplates()[0].body,"Original");
  } finally { delete globalThis.localStorage; }
});

test("logical campaign deletion retains reports and prevents active or foreign deletion", async () => {
  const storage = new Map();
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key,value) => storage.set(key,value) };
  try {
    const report = [{id:"r",status:"delivered"}];
    saveCampaigns([
      {id:"past",organizationId:"a",status:"completed",recipients:report,templateId:"t"},
      {id:"next",organizationId:"a",status:"scheduled"},
      {id:"other",organizationId:"b",status:"completed"},
    ]);
    assert.deepEqual(await archive.deleteArchivedRecords("Campaigns",["past","next","other"].map(id=>({id})),{organizationId:"a"}),
      {successful:["past"],failed:["next","other"]});
    assert.ok(loadCampaigns()[0].deletedAt);
    assert.deepEqual(loadCampaigns()[0].recipients,report);
    assert.equal(loadCampaigns()[0].templateId,"t");
    assert.equal(loadCampaigns()[0].status,"completed");
    assert.equal(loadCampaigns()[1].deletedAt,undefined);
  } finally { delete globalThis.localStorage; }
});

test("bulk template deletion yields between batches and retains failures", async () => {
  const storage = new Map();
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key,value) => storage.set(key,value) };
  try {
    const records = Array.from({length: 1002}, (_, id) => ({id, organizationId:"a", status:"approved", archivedAt:1}));
    templates.saveTemplates(records);
    saveCampaigns([{id:"active", organizationId:"a", templateId:1001, status:"scheduled"}]);
    const progress = [];
    const result = await archive.deleteArchivedRecords("Templates", records, {organizationId:"a"}, count => progress.push(count));
    assert.equal(result.successful.length,1001);
    assert.deepEqual(result.failed,[1001]);
    assert.deepEqual(progress,[500,1000,1002]);
    assert.equal(templates.loadTemplates().length,1002);
    assert.deepEqual(templates.archivedTemplatesForOrganization(templates.loadTemplates(),"a").map(({id})=>id),[1001]);
  } finally { delete globalThis.localStorage; }
});
