import assert from "node:assert/strict";
import test from "node:test";
import { changeArchive } from "../src/services/archiveRepository.js";
import { loadCampaigns, saveCampaigns } from "../src/services/demoCampaigns.js";
import { createTemplateService, loadTemplates, activeTemplatesForOrganization, archivedTemplatesForOrganization,
  saveTemplates, recordTemplateUsage } from "../src/services/demoTemplates.js";

test("Recent archive accepts legacy completed campaign status and preserves history on reload and restore", async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key),
  };
  try {
    const org = "demo-vritti";
    const template = {id:42, name:"diwali", status:"approved", body:"Offer", headerContent:{media:{id:"media"}}};
    const campaign = {id:"past", name:"diwali_sale", status:" Completed ", organizationId:org, templateId:"42",
      recipients:[{id:"recipient",status:"read"}], templateSnapshot:{id:42,body:"Historical offer"}};
    saveTemplates([template]);
    saveCampaigns([campaign]);
    recordTemplateUsage(42);
    const query = {query:"", page:1, limit:25, range:"any", dateType:"updatedAt"};
    const service = createTemplateService();
    await service.toggleFavorite(42, true);
    assert.deepEqual((await service.getRecentTemplates(query)).records.map(r=>r.id),[42]);
    const target = {id:"42",archivedAt:null};
    const result = await changeArchive("Templates",[target],{organizationId:org},false);
    assert.deepEqual(result,{successful:["42"],failed:[]});
    assert.deepEqual(loadCampaigns(),[campaign]);
    const archived = archivedTemplatesForOrganization(loadTemplates(),org)[0];
    assert.equal(archived.id,42);
    assert.deepEqual(archived.headerContent,template.headerContent);
    for (const get of [service.getTemplates, service.getRecentTemplates, service.getFavoriteTemplates]) {
      assert.deepEqual((await get(query)).records,[]);
    }
    assert.deepEqual(activeTemplatesForOrganization(loadTemplates(),org),[]);
    assert.equal((await service.getTemplateById(42,{historical:true})).body,"Offer");
    await changeArchive("Templates",[{id:42,archivedAt:archived.archivedAt}],{organizationId:org},true);
    assert.deepEqual(loadTemplates(),[template]);
    assert.equal((await createTemplateService().getRecentTemplates(query)).records[0].status,"Approved");
  } finally { delete globalThis.localStorage; }
});

test("genuine active dependencies and organization mismatches report exact reasons", async () => {
  const store = new Map();
  globalThis.localStorage = {getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  try {
    saveTemplates([{id:"used",organizationId:"a",name:"Active template"},
      {id:"foreign",organizationId:"b",name:"Foreign template"},{id:"stale",organizationId:"a",archivedAt:123}]);
    saveCampaigns([{id:"active",name:"Scheduled sale",organizationId:"a",status:" Scheduled ",templateSnapshot:{id:"used"}}]);
    const reasons = new Map();
    const result = await changeArchive("Templates",["used","foreign","stale","missing"].map(id=>({id,archivedAt:null})),
      {organizationId:"a"},false,undefined,(id,reason)=>reasons.set(id,reason));
    assert.deepEqual(result.successful,[]);
    assert.match(reasons.get("used"),/Scheduled sale.*scheduled/i);
    assert.match(reasons.get("foreign"),/another organization/i);
    assert.match(reasons.get("stale"),/changed after selection/i);
    assert.match(reasons.get("missing"),/no longer exists/i);
  } finally { delete globalThis.localStorage; }
});
