/* Payroll helpers shared by the browser and tests. All legal inputs are editable. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.SchoolPayroll=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function number(value){
    if(typeof value==='number')return value;
    const text=String(value==null?'':value).trim().replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/٫/g,'.').replace(/[,٬\s]/g,'');
    return text===''?0:Number(text);
  }
  function first(record,keys,fallback){
    for(const key of keys)if(record[key]!=null&&record[key]!=='')return number(record[key]);
    return fallback;
  }
  function g2j(gy,gm,gd){const t=[0,31,59,90,120,151,181,212,243,273,304,334];let jy=gy>1600?979:0;gy-=gy>1600?1600:621;const g2=gm>2?gy+1:gy;let d=365*gy+Math.floor((g2+3)/4)-Math.floor((g2+99)/100)+Math.floor((g2+399)/400)-80+gd+t[gm-1];jy+=33*Math.floor(d/12053);d%=12053;jy+=4*Math.floor(d/1461);d%=1461;if(d>365){jy+=Math.floor((d-1)/365);d=(d-1)%365}return[jy,d<186?1+Math.floor(d/31):7+Math.floor((d-186)/30),1+(d<186?d%31:(d-186)%30)]}
  function j2g(jy,jm,jd){let gy=jy>979?1600:621;jy-=jy>979?979:0;let d=365*jy+Math.floor(jy/33)*8+Math.floor((jy%33+3)/4)+78+jd+(jm<7?(jm-1)*31:(jm-7)*30+186);gy+=400*Math.floor(d/146097);d%=146097;if(d>36524){gy+=100*Math.floor(--d/36524);d%=36524;if(d>=365)d++}gy+=4*Math.floor(d/1461);d%=1461;if(d>365){gy+=Math.floor((d-1)/365);d=(d-1)%365}let gd=d+1;const sal=[0,31,(gy%4==0&&gy%100!=0)||gy%400==0?29:28,31,30,31,30,31,31,30,31,30,31];let gm;for(gm=0;gm<13&&gd>sal[gm];gm++)gd-=sal[gm];return[gy,gm,gd]}
  function monthLength(year,month){if(month<=6)return 31;if(month<=11)return 30;return g2j(...j2g(year,12,30))[1]===12?30:29}
  function profile(employee){
    const e=employee||{};
    return {base:first(e,['salary','sal','baseSalary'],0),responsibility:first(e,['responsibility','resp'],0),persons:first(e,['supplementPersons'],1),basis:e.salaryBasis||'monthly30',baseInsured:e.baseInsured!==false,responsibilityInsured:e.responsibilityInsured!==false,overtimeInsured:e.overtimeInsured!==false};
  }
  function selectEmployee(staff,id){
    const active=(staff||[]).filter(x=>x.active!==false);
    return active.find(x=>String(x.id)===String(id))||active[0]||null;
  }
  function group(item){
    if(item.id==='taxExempt')return 'rule';
    if(['er','eu'].includes(item.id))return 'employer';
    if(['ei','tax','supplement'].includes(item.id))return 'deduction';
    return 'benefit';
  }
  function defaultInsured(id){return ['housing','food','marital','seniority'].includes(id);}
  function calculate(input){
    const e=input.employee;
    if(!e||e.active===false)return {error:'ابتدا یک کارمند فعال انتخاب کنید.'};
    const p=profile(e),year=number(input.year),month=number(input.month),ot=number(input.overtime),otherDed=number(input.otherDed),monthDays=number(input.monthDays),workingDays=number(input.workingDays),kids=number(e.kids);
    if(!Number.isInteger(year)||year<1300||year>1600||!Number.isInteger(month)||month<1||month>12)return {error:'ماه و سال شمسی را صحیح وارد کنید.'};
    if(!Number.isInteger(monthDays)||monthDays!==monthLength(year,month)||!Number.isInteger(workingDays)||workingDays<1||workingDays>monthDays)return {error:'روزهای کارکرد باید از ۱ تا تعداد روزهای همین ماه باشد.'};
    if(!Number.isFinite(p.base)||p.base<=0)return {error:'حقوق پایه این کارمند ثبت نشده است؛ در «اطلاعات حقوقی کارمند» مبلغ حقوق پایه را ثبت کنید.'};
    if(![p.base,p.responsibility,p.persons,kids,ot,otherDed].every(x=>Number.isFinite(x)&&x>=0)||!Number.isInteger(p.persons)||!Number.isInteger(kids))return {error:'مبالغ و تعداد افراد باید عدد معتبر و غیرمنفی باشند.'};
    const selected=new Set(input.selected||[]);
    const items=(input.items||[]).map(x=>Object.assign({},x,{enabled:x.id==='taxExempt'?!!x.enabled:selected.has(x.id),value:number(x.value),insured:x.insured??defaultInsured(x.id),prorate:x.prorate??!['bonus','years','leave','mission'].includes(x.id)}));
    for(const x of items){
      if(!x.enabled)continue;
      if(!Number.isFinite(x.value)||x.value<0)return {error:'مقدار «'+x.title+'» را در اطلاعات پایه سالانه اصلاح کنید.'};
      if(!['fixed','percent','perChild','perPerson'].includes(x.type))return {error:'روش محاسبه «'+x.title+'» مشخص نیست؛ در اطلاعات پایه سالانه یک روش قابل محاسبه انتخاب کنید.'};
    }
    const ratio=workingDays/monthDays;
    const base=Math.round(p.base*(p.basis==='daily'?workingDays:p.basis==='monthly'?ratio:workingDays/30)),responsibility=Math.round(p.responsibility*ratio),overtime=Math.round(ot),manualDed=Math.round(otherDed),start=base+responsibility+overtime;
    const allowances=[],deductions=[];
    let gross=start,insured=(p.baseInsured?base:0)+(p.responsibilityInsured?responsibility:0)+(p.overtimeInsured?overtime:0);
    const amount=(x,bases,prorate)=>{
      let a=0;
      if(x.type==='fixed')a=x.value;
      if(x.type==='perChild')a=x.value*kids;
      if(x.type==='perPerson')a=x.value*p.persons;
      if(x.type==='percent')a=(bases[x.base]??bases.gross)*x.value/100;
      else if(prorate&&x.prorate)a*=ratio;
      return Math.round(a);
    };
    // A common reference prevents percentage benefits depending on their display order.
    for(const x of items.filter(x=>x.enabled&&group(x)==='benefit')){
      const v=amount(x,{base,gross:start,insured:e.insured===false?0:insured,taxable:start},true);
      if(!Number.isFinite(v))return {error:'تعداد فرزندان یا مبلغ مزایا معتبر نیست.'};
      allowances.push({id:x.id,title:x.title,value:v,type:x.type,insured:x.insured});gross+=v;if(x.insured)insured+=v;
    }
    const insuredBase=e.insured===false?0:insured,nonInsuredBase=e.insured===false?gross:gross-insured;
    const exemption=items.find(x=>x.id==='taxExempt'&&x.enabled);
    const taxableBase=gross,taxable=Math.max(0,gross-(exemption?amount(exemption,{base,gross,insured:insuredBase,taxable:gross},false):0));
    const bases={base,gross,insured:insuredBase,taxable};
    let employeeInsurance=0,employerInsurance=0,unemploymentInsurance=0,tax=0,supplement=0;
    for(const x of items.filter(x=>x.enabled&&group(x)==='deduction')){
      const v=x.id==='ei'&&e.insured===false?0:amount(x,bases,x.id==='supplement');
      deductions.push({id:x.id,title:x.title,value:v,type:x.type});
      if(x.id==='ei')employeeInsurance=v;if(x.id==='tax')tax=v;if(x.id==='supplement')supplement=v;
    }
    for(const x of items.filter(x=>x.enabled&&group(x)==='employer')){
      const v=e.insured===false?0:amount(x,bases,false);
      if(x.id==='er')employerInsurance=v;if(x.id==='eu')unemploymentInsurance=v;
    }
    if(manualDed)deductions.push({id:'manual',title:'سایر کسورات این ماه',value:manualDed,type:'fixed'});
    const totalDed=deductions.reduce((a,x)=>a+x.value,0),net=gross-totalDed;
    if(![gross,totalDed,employerInsurance,unemploymentInsurance].every(Number.isSafeInteger)||net<0)return {error:'جمع کسورات از حقوق و مزایا بیشتر است یا مبلغ معتبر نیست.'};
    return {emp:e.id,year,month,monthDays,workingDays,base,responsibility,overtime,otherDed:manualDed,otherPayable:manualDed+supplement,allowances,deductions,gross,totalDed,net,insuredBase,nonInsuredBase,taxableBase,taxable,employeeInsurance,employerInsurance,unemploymentInsurance,tax,items,employeeSnapshot:Object.assign({},e),profileSnapshot:Object.assign({},p)};
  }
  function journalLines(x){
    return [['salary_exp',x.gross,0],['ins_er',x.employerInsurance+x.unemploymentInsurance,0],['salary_pay',0,x.net],['ins_pay',0,x.employeeInsurance+x.employerInsurance+x.unemploymentInsurance],['tax_pay',0,x.tax],['oth_pay',0,x.otherPayable]];
  }
  function earningsRows(x){return [{title:'حقوق پایه',value:x.base},{title:'حق مسئولیت',value:x.responsibility},{title:'اضافه‌کاری / حق‌التدریس',value:x.overtime}].concat(x.allowances||[]);}
  return {number,profile,selectEmployee,group,defaultInsured,calculate,journalLines,earningsRows};
});
