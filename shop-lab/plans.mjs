export function plan(rank,created,now=new Date()){
  if(rank<=10)return {label:"Bezterminowo bez abonamentu",discount:100};
  const end=new Date(created);
  end.setUTCMonth(end.getUTCMonth()+3,1);
  const last=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate();
  end.setUTCDate(Math.min(created.getUTCDate(),last));
  if(rank<=20&&now<end)return {label:"−60% do "+end.toISOString().slice(0,10),discount:60};
  return {label:"Standard",discount:0};
}

