const fs = require('node:fs');
const path = require('node:path');
const directory = path.join(__dirname, 'data');
fs.mkdirSync(directory,{recursive:true});
function seed(name, value) {
  try { fs.writeFileSync(path.join(directory,name),JSON.stringify(value,null,2),{flag:'wx'}); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
}
const lead = {Sr:1, FY:'2026-2027',Date:'2026-12-01','Company Name':'Example Handling Ltd','Contact Person':'Demo Buyer',Email:'buyer@example.invalid','Product Type':'SGEOT','Capacity / Specs':'1 t, 4 m span','Inquiry Status':'QUOTATION SHARED','Lead Owner':'SALES','Quotation No':'DEMO-Q-01','Quotation Shared Value':18000};
seed('lead_tracker_db.json',{leads:[lead],nextSr:2});
seed('sales_docs.json',[{id:'DEMO-PO',docType:'PO',docNo:'DEMO-PO-01',docDate:'2026-12-02',customer:lead['Company Name'],product:'Sample single girder crane',productCategory:'SGEOT',basicValue:18000,gstValue:3240,grossValue:21240}]);
seed('projects.json',[{id:'P-001',projectName:'Sample single girder crane',productType:'SGEOT',clientName:lead['Company Name'],poDocId:'DEMO-PO',poNo:'DEMO-PO-01',quoteRef:'DEMO-Q-01',status:'Design Phase',activities:[],assignedTeam:'Demo Projects'}]);
seed('project_planning.json',[{id:'DEMO-PLAN',sheet:'DEMO',customer:lead['Company Name'],description:'Sample lifting system',projectId:'P-001',quantity:1,status:'Planning',progress:'0%',amount:18000}]);
