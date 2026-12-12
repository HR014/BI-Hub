const fs = require('node:fs');
const path = require('node:path');
const directory = path.join(__dirname, 'data');
fs.mkdirSync(directory,{recursive:true});
function seed(name, value) {
  try { fs.writeFileSync(path.join(directory,name),JSON.stringify(value,null,2),{flag:'wx'}); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
}
const date = days => {
  const d = new Date();
  d.setDate(d.getDate()+days);
  return d.toLocaleDateString('sv-SE');
};
const products = ['SGEOT','DGEOT','Jib Crane','Hoist','KBK / LCS','Monorail'];
const stages = ['ORDER WON','ORDER WON','ORDER WON','NEW','QUOTATION REQ.','QUOTATION SHARED','LOST','IN PROCESS'];
const leads = Array.from({length:16}, (_,i)=>{
  const day=date(-i*3);
  const fy=Number(day.slice(0,4))-(Number(day.slice(5,7))<4?1:0);
  const quoted=[0,1,2,5].includes(i%8);
  return {Sr:i+1,Date:day,FY:fy+'-'+(fy+1),'Company Name':'Example Works '+(i+1),
    'Contact Person':'Demo Buyer '+(i+1),Email:'buyer'+i+'@example.invalid',
    'Product Type':products[i%products.length],'Capacity / Specs':'Qty: 1 | SWL: 1T | Span: 4 m | HOL: 6 m',
    'Inquiry Status':stages[i%8],'Lead Owner':'SALES',State:['Goa','Karnataka','Gujarat'][i%3],
    'Expected Order Value':18000+i*1000,'Quotation No':quoted?'DEMO-Q-'+(i+1):'',
    'Quotation Shared Value':quoted?18000+i*1000:0};
});
seed('lead_tracker_db.json',{leads,nextSr:leads.length+1});
const orders=leads.slice(0,4).map((l,i)=>({
  id:'DEMO-PO-'+i,docType:'PO',docNo:'DEMO-PO-0'+(i+1),docDate:l.Date,
  customer:l['Company Name'],product:'Demo '+l['Product Type'],productCategory:l['Product Type'],
  basicValue:l['Expected Order Value'],gstValue:(18000+i*1000)*0.18,grossValue:Math.round((18000+i*1000)*1.18)
}));
seed('sales_docs.json',[...orders,{...orders[0],docType:'INVOICE',id:'DEMO-INV',docNo:'DEMO-INV-01',poNo:orders[0].docNo}]);
seed('projects.json',orders.slice(0,3).map((o,i)=>({
  id:'P-00'+(i+1),projectName:o.product,productType:o.productCategory,clientName:o.customer,
  poDocId:o.id,poNo:o.docNo,quoteRef:leads[i]['Quotation No'],expectedDelivery:date([2,10,24][i]),
  status:['Design Phase','In Production','In Progress'][i],activities:[],assignedTeam:'Demo Projects'
})));
seed('project_planning.json',orders.map((o,i)=>({id:'DEMO-PLAN-'+i,sheet:'DEMO',customer:o.customer,
  description:o.product,projectId:i<3?'P-00'+(i+1):'',quantity:1,status:'Planning',progress:'0%',amount:o.basicValue})));
const rfqFile=path.join(directory,'RFQ.xlsx');
if (!fs.existsSync(rfqFile) && !fs.existsSync(path.join(directory,'RFQ_Standardized.xlsx'))) {
  const XLSX=require('xlsx');
  const book=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book,XLSX.utils.json_to_sheet(leads.slice(3,6).map((l,i)=>({...l,'Sr no':i+1}))),'RFQ');
  XLSX.writeFile(book,rfqFile);
}
seed('incoming_rfqs.json',leads.slice(3,6).map((lead,i)=>({
  ...lead,id:'DEMO-RFQ-'+i,status:'PENDING',sharedBy:'Demo Sales',createdAt:lead.Date+'T09:00:00Z'
})));
