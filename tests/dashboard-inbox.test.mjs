import assert from "node:assert/strict";
import test from "node:test";
import * as model from "../src/pages/dashboard/dashboardInbox.js";

test("Dashboard counts scoped open, assigned, unassigned and closing Inbox threads", () => {
  const now = 2_000_000_000_000;
  const org = "workspace";
  const owner = {current:{id:"owner"},admin:true};
  const records = [
    {organizationId:org,status:"open",assignedTo:"owner",lastInboundAt:now-23*3600000},
    {organizationId:org,status:"open",assignedTo:"unassigned",lastInboundAt:now-25*3600000},
    {organizationId:org,status:"pending",assignedTo:"agent",lastInboundAt:now},
    {organizationId:org,status:"resolved",assignedTo:"owner",lastInboundAt:now},
    {organizationId:"foreign",status:"open",assignedTo:"owner",lastInboundAt:now-23*3600000},
  ];
  assert.deepEqual(model.dashboardInboxCounts(records,org,owner,now),[2,1,1,1]);
  assert.deepEqual(model.dashboardInboxCounts(records,org,{current:{id:"agent"},admin:false},now),[0,1,0,0]);
  assert.deepEqual(model.dashboardInboxCounts(records,org,{},now),[0,0,0,0]);
});

test("closing-window dashboard KPI excludes expired and >180-minute windows",()=>{
  const now=2_000_000_000_000, org="workspace";
  const records=[180,181,0,-1].map(minutes=>({organizationId:org,status:"open",lastInboundAt:now-(1440-minutes)*60000}));
  assert.deepEqual(model.dashboardInboxCounts(records,org,{current:{id:"owner"},admin:true},now),[4,0,4,1]);
});
