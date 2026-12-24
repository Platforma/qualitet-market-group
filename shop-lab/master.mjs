import {finance} from "./finance.mjs";
const date=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Warsaw",dateStyle:"short"});
async function ollama(){
 const res=await fetch("http://127.0.0.1:11434/api/tags",{redirect:"error",signal:AbortSignal.timeout(1500)});
 if(!res.ok)throw Error();
 const {models}=await res.json();
 if(!Array.isArray(models))throw Error();
 return models.length;
}
export async function master(db,now=new Date(),check=ollama){
 if(db.databaseName!=="shop_lab")throw Error("Local only");
 const safe=fn=>Promise.resolve().then(fn).catch(()=>null);
 const [ai,ping,orders,partners,campaigns]=await Promise.all([
  safe(check),safe(async()=> (await db.command({ping:1})).ok),safe(()=>finance(db)),
  safe(()=>db.collection("partner_demo_stores").countDocuments({status:{$ne:"suspended"}})),
  safe(async()=>{const ads=db.collection("tv_demo"),range={start:{$lte:now},end:{$gt:now}};
   return {active:await ads.countDocuments({...range,approved:true}),inactive:await ads.countDocuments({...range,approved:false})}})
 ]);
 const today=Date.parse(date.format(now)+"T00:00:00Z");
 const daily=orders&&Array.from({length:30},(_,i)=>({date:new Date(today-(29-i)*86400000).toISOString().slice(0,10),gross:0,fee:0,count:0}));
 for(const row of orders??[]){
  const day=daily.find(d=>d.date===row.date.slice(0,10));if(!day)continue;
  day.count++;day.gross+=row.gross;
  day.fee=day.fee===null||row.fee===null?null:day.fee+row.fee;
 }
 const incomplete=daily?.some(d=>d.fee===null);
 const states=[
  ["HENRYK AI · Ollama",ai===null?"Brak połączenia":"Modele: "+ai,"Sprawdzana jest lista modeli lokalnych. Generowanie odpowiedzi i panel HENRYK AI wymagają oddzielnego testu.",!ai],
  ["Shop · MongoDB",ping===1?"Połączono":"Niedostępna","Test połączenia z bazą shop_lab na tym komputerze.",ping!==1],
  ["PARTNER",partners===null?"Brak odczytu":"Profile: "+partners,"Profile demonstracyjne bez zawieszonych kont.",partners===null],
  ["QUALITET TV",campaigns?"Nieaktywne: "+campaigns.inactive:"Brak odczytu","Nieaktywne pakiety w okresie emisji są wstrzymane lub oczekują na zatwierdzenie.",!campaigns||campaigns.inactive>0],
  ["Finanse",!orders?"Błąd raportu":incomplete?"Brak stawek":"Dane testowe","Płatności z lokalnej bazy. Niespójne dane blokują raport. Brak prowizji blokuje sumę za dany okres.",!orders||!!incomplete]
 ];
 return {states,partners,spots:campaigns?.active??null,daily,time:now.toLocaleString("pl-PL",{timeZone:"Europe/Warsaw"}),
 alert:states.filter(s=>s[3]).map(s=>s[0]+" · "+s[1]).join("   /   ")};
}
