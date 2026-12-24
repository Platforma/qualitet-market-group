import {master} from "./master.mjs";
import {createServer} from "node:http";
import {randomBytes,scrypt,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
import {pathToFileURL} from "node:url";
import {readFileSync} from "node:fs";
import {MongoClient} from "mongodb";
import {TOTP,Secret} from "otpauth";
import {panel} from "./finance.mjs";
import {partners} from "./partner.mjs";
import {tv} from "./tv.mjs";

const derive=promisify(scrypt);
const token=()=>randomBytes(32).toString("hex");
export async function passwordRecord(password,salt=token()){
  if(typeof password!=="string"||password.length<14||password.length>256)throw Error("Password length");
  return {salt,hash:(await derive(password,salt,64,{N:131072,r:8,p:1,maxmem:256*1024*1024})).toString("hex")};
}
export async function identity(db,accounts,clock=Date.now){
  if(db.databaseName!=="shop_lab"||!Array.isArray(accounts)||!accounts.some(u=>u.role==="owner"))throw Error("Local owner required");
  const users=new Map(),sessions=new Map(),secrets=new Set();
  for(const u of accounts){
    if(!["owner","admin","partner"].includes(u.role)||typeof u.login!=="string"||!/^[a-z0-9._-]{2,64}$/.test(u.login)||
      users.has(u.login)||!(/^[a-f0-9]{64}$/).test(u.salt)||!(/^[a-f0-9]{128}$/).test(u.hash)||
      !/^[A-Z2-7]{32}$/.test(u.secret)||secrets.has(u.secret)||
      (u.role==="partner"&&(typeof u.ownerUserId!=="string"||!u.ownerUserId)))throw Error("Invalid local profile");
    secrets.add(u.secret);
    users.set(u.login,{...u,otp:new TOTP({secret:Secret.fromBase32(u.secret)}),counter:-1});
  }
  const f=panel(db),p=await partners(db),v=tv(db);
  const logo=readFileSync(new URL("./public/branding/icon-512.png",import.meta.url)).toString("base64");
  const dashboard=readFileSync(new URL("./master.html",import.meta.url),"utf8")
    .replace("LOGO_DATA",logo).replace("MODE_TEXT","TEST").replace("DEMO_DATA","null")
    .replace("FIN_PATH",f.key+"/").replace("TV_PATH",v.root).replace("PART_PATH",p.owner)
    .replace('<div id="actions"></div>','<form method="post" action="/logout"><button>Wyloguj</button></form><form method="post" action="/logout-all"><button>Wyloguj wszystkie moje sesje</button></form>');
  const page=body=>'<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>QUALITET ID</title><style>body{background:#091628;color:white;max-width:440px;margin:8vh auto;padding:24px;font:17px system-ui}main{padding:26px;background:#132b44;border-radius:20px}input,a,button{box-sizing:border-box;display:block;width:100%;margin:12px 0;padding:13px;border-radius:10px;font:inherit;border:0}a,button{background:#92efda;color:#10243a;text-decoration:none;cursor:pointer}img{border-radius:15px}</style><main><img width="58" alt="QUALITET" src="data:image/png;base64,'+logo+'"><h1>QUALITET ID</h1><p>Środowisko testowe</p>'+body+'</main></html>';
  const form='<form method="post" action="/login"><label>Login<input name="login" required></label><label>Hasło testowe<input name="password" type="password" required></label><label>Kod z aplikacji<input name="otp" inputmode="numeric" pattern="[0-9]{6}" required></label><button>Zaloguj</button></form>';
  const cookie="qid_"+token().slice(0,16);
  let busy=false,failures=0,until=0;
  const server=createServer(async(req,res)=>{
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("Content-Security-Policy","default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
    const host="127.0.0.1:"+req.socket.localPort;
    const end=(code,body="")=>res.writeHead(code,{"Content-Type":"text/html; charset=utf-8"}).end(body);
    const redirect=()=>res.writeHead(303,{Location:"/"}).end();
    const setCookie=value=>res.setHeader("Set-Cookie",cookie+"="+value+"; HttpOnly; SameSite=Strict; Path=/; Max-Age="+(value?28800:0));
    try{
      if(req.headers.host!==host||!["GET","POST"].includes(req.method)||
         (req.method==="POST"&&req.headers.origin!=="http://"+host))return end(403);
      const now=clock();
      for(const [k,s] of sessions)if(s.last+900000<=now||s.start+28800000<=now)sessions.delete(k);
      const sid=(req.headers.cookie??"").split(/; */).find(c=>c.startsWith(cookie+"="))?.slice(cookie.length+1);
      const active=sessions.get(sid);
      if(req.url==="/login"&&req.method==="POST"){
        if(busy||now<until)return end(429,page("<p>Spróbuj później.</p>"+form));
        if(req.headers["content-type"]?.split(";")[0]!=="application/x-www-form-urlencoded")return end(415);
        let input="";
        req.setEncoding("utf8");
        for await(const part of req){input+=part;if(input.length>4096)return end(413)}
        if(busy||clock()<until)return end(429);
        busy=true;
        try{
          const data=new URLSearchParams(input),user=users.get(data.get("login"));
          const pw=data.get("password")??"",otp=data.get("otp")??"";
          const record=await passwordRecord(pw.length>=14&&pw.length<=256?pw:"invalid-password",user?.salt);
          const time=clock(),counter=Math.floor(time/30000);
          if(!user||pw.length<14||pw.length>256||!timingSafeEqual(Buffer.from(record.hash),Buffer.from(user.hash))||
             !/^\d{6}$/.test(otp)||user.otp.validate({token:otp,timestamp:time,window:0})!==0||counter<=user.counter){
            if(++failures>=5){until=time+60000;failures=0}
            return end(401,page("<p>Sprawdź dane i aktualny kod.</p>"+form));
          }
          failures=0;user.counter=counter;sessions.delete(sid);
          const key=token();sessions.set(key,{user,start:time,last:time});setCookie(key);return redirect();
        }finally{busy=false}
      }
      if(!active)return req.url==="/"?end(200,page(form)):end(401);
      const {user}=active,owner=user.role==="owner",staff=owner||user.role==="admin";
      if(req.method==="POST"&&["/logout","/logout-all"].includes(req.url)){
        for(const [key,s] of sessions)if(key===sid||(req.url==="/logout-all"&&s.user===user))sessions.delete(key);
        setCookie("");return redirect();
      }
      if(req.method==="GET"&&req.url==="/master"){
        if(!owner)return end(403);
        const snapshot=await master(db,new Date(now));
        res.writeHead(200,{"Content-Type":"application/json"}).end(JSON.stringify(snapshot));return;
      }
      if(req.method==="GET"&&req.url==="/"){
        active.last=now;
        const shop=owner?p.owner:staff?null:await p.forUser(user.ownerUserId);
        const count=[...sessions.values()].filter(s=>s.user===user).length;
        if(owner){
          const nonce=token();
          res.setHeader("Content-Security-Policy","default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
          return end(200,dashboard.replace("NONCE_VALUE",nonce).replace("SESSION_COUNT",String(count)));
        }
        return end(200,page('<p>'+user.login+' · Aktywne sesje: '+count+'</p>'+
          (owner?'<a href="'+f.key+'/">Finanse i przychody</a>':'')+
          (staff?'<a href="'+v.root+'">TV i reklamy</a>':'')+
          (shop?'<a href="'+shop+'">Panel partnera</a>':'')+
          '<form method="post" action="/logout"><button>Wyloguj</button></form><form method="post" action="/logout-all"><button>Wyloguj wszystkie moje sesje</button></form>'));
      }
      const target=owner&&req.url.startsWith(f.key+"/")?f:staff&&req.url.startsWith(v.root)?v:
        owner||(user.role==="partner"&&p.scope(req.url)===user.ownerUserId&&req.url.startsWith(await p.forUser(user.ownerUserId)||"//"))?p:null;
      if(!target)return end(403);
      if(!req.url.includes("/api/public/tv-ads"))active.last=now;
      await target.server.listeners("request")[0](req,res);
    }catch{if(!res.headersSent)end(500);else res.end()}
  });
  return {server,financePath:f.key+"/",tvPath:v.root,partnerPath:p.owner};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const uri=process.env.MONGODB_URI;
  if(!/^mongodb:\/\/127\.0\.0\.1:\d{1,5}\/shop_lab$/.test(uri??""))throw Error("Local shop_lab required");
  const accounts=JSON.parse(process.env.QUALITET_LAB_USERS??"[]");
  const client=await new MongoClient(uri,{directConnection:true,serverSelectionTimeoutMS:3000}).connect();
  const {server}=await identity(client.db("shop_lab"),accounts);
  server.listen(0,"127.0.0.1",()=>console.log("http://127.0.0.1:"+server.address().port+"/"));
  for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>server.close(()=>client.close()));
}
