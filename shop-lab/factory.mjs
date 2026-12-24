const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;

export function terms(input={},base){
  const {minimum=1,tiers=[],ownBrand=false,promoted=false}=input;
  if(!integer(minimum,1,1000000)||!integer(base,1,100000000)||
    !Array.isArray(tiers)||tiers.length>12||typeof ownBrand!=="boolean"||
    typeof promoted!=="boolean")throw Error("Invalid terms");
  const levels=[{from:minimum,price:base}];
  for(const {from,price} of tiers){
    const prev=levels.at(-1);
    if(!integer(from,prev.from+1,1000000)||!integer(price,1,prev.price-1))
      throw Error("Invalid quantity or price");
    levels.push({from,price});
  }
  return {minimum,levels,ownBrand,promoted};
}

// Simulation only. The optional fee is calculated once on the gross batch total.
export function quote(offer,quantity,brand="",bps=null){
  if(!integer(quantity,offer.minimum,1000000)||typeof brand!=="string"||
    brand.length>80||(brand.trim()&&!offer.ownBrand)||
    (bps!==null&&!integer(bps,0,10000)))throw Error("Invalid quote");
  const unit=offer.levels.findLast(l=>quantity>=l.from).price;
  const gross=quantity*unit;
  const fee=bps===null?null:Number((BigInt(gross)*BigInt(bps)+5000n)/10000n);
  return {unit,gross,fee,quantity,brand:brand.trim(),platform:"QUALITET"};
}
